/**
 * /api/chat/route.ts
 *
 * Ultra-fast SSE endpoint for Ask CareerPilot.
 * - Resolves local/OTP sessions in <1ms (never blocks on unreachable Supabase)
 * - Streams real LLM tokens when GEMINI_API_KEY / OPENAI_API_KEY is configured
 * - Streams instant (<100ms) grounded CareerPilot guidance when no external LLM key is configured or provider fails
 */

import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { createClient } from '@/utils/supabase/server';
import { getAIProvider } from '@/lib/ai/provider';
import { buildChatContext } from '@/lib/ai/context-builder';
import { checkUserQuota, recordUserUsage, estimateCostCents } from '@/lib/ai/quota-manager';
import { CHAT_TOOLS_DEFINITIONS, executeTool, SensitiveActionProposal } from '@/lib/ai/chat-tools';
import { buildLocalCareerMentorReply } from '@/lib/ai/localCareerMentor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ChatRequestSchema = z.object({
  message: z.string().max(10000).optional(),
  prompt: z.string().max(10000).optional(),
  sessionId: z.string().nullable().optional(),
  attachedContent: z.string().max(30000).nullable().optional(),
  rememberAcrossChats: z.boolean().optional(),
  stream: z.boolean().optional(),
  userId: z.string().optional(),
  profileState: z.any().optional(),
});

function withFastTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function buildFallbackPromptMessages(
  messageText: string,
  profileState: any,
  attachedContent?: string
) {
  const targetRole = profileState?.targetRole || 'Software Developer (SDE)';
  const readiness = profileState?.readinessScore ?? 0;
  const skills = Array.isArray(profileState?.skills)
    ? profileState.skills.map((s: any) => s?.name).filter(Boolean).join(', ')
    : '';
  const projects = Array.isArray(profileState?.projects)
    ? profileState.projects.map((p: any) => p?.title).filter(Boolean).join(', ')
    : '';

  return {
    messages: [
      {
        role: 'system' as const,
        content: `You are CareerPilot, a concise college placement mentor. Answer directly with markdown and 1 concrete next step. Never invent skills or scores.
VERIFIED DATA:
- Target Role: ${targetRole}
- Readiness Score: ${readiness}%
- Skills: ${skills || 'None listed yet'}
- Projects: ${projects || 'None listed yet'}${
          attachedContent ? `\nATTACHED DOCUMENT:\n${attachedContent.slice(0, 3000)}` : ''
        }`,
      },
      { role: 'user' as const, content: messageText },
    ],
    retrievedChunkIds: [] as string[],
    groundingSources: [
      `Target Role: ${targetRole}`,
      `Readiness Score: ${readiness}%`,
      ...(skills ? [`Skills: ${skills.split(',').length}`] : []),
    ],
  };
}

export async function POST(req: NextRequest) {
  const startMs = Date.now();

  try {
    const rawBody = await req.json().catch(() => ({}));
    const parsed = ChatRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const messageText = (parsed.data.message || parsed.data.prompt || '').trim();
    if (!messageText) {
      return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
    }

    const attachedContent = parsed.data.attachedContent || undefined;
    const rememberAcrossChats = parsed.data.rememberAcrossChats;
    const profileState = parsed.data.profileState;
    const rawSessionId = parsed.data.sessionId?.trim();
    const isUuid =
      rawSessionId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawSessionId);
    let sessionId = isUuid ? rawSessionId : undefined;

    // 1. Fast cookie check: avoid slow Supabase network calls when running on local/OTP cookie session
    const cookieStore = await cookies().catch(() => null);
    const allCookies = cookieStore?.getAll() || [];
    const hasSupabaseCookie = allCookies.some(
      (c) =>
        c.name.startsWith('sb-') &&
        c.name.includes('-auth-token') &&
        c.name !== 'sb-careerpilot-auth-token' &&
        Boolean(c.value && c.value.trim() !== '' && c.value !== 'demo')
    );
    const localCookieUserId = cookieStore?.get('careerpilot_user_id')?.value
      ? decodeURIComponent(cookieStore.get('careerpilot_user_id')!.value)
      : null;

    const supabase = await createClient();
    let userId = localCookieUserId || parsed.data.userId || 'guest_user';
    let hasSupabaseAuth = false;

    if (hasSupabaseCookie) {
      const authRes = await withFastTimeout(
        supabase.auth.getUser().catch(() => ({ data: { user: null } })),
        700,
        { data: { user: null } }
      );
      if (authRes?.data?.user?.id) {
        userId = authRes.data.user.id;
        hasSupabaseAuth = true;
      }
    }

    if (hasSupabaseAuth) {
      const quotaCheck = await withFastTimeout(
        checkUserQuota(userId, supabase).catch(() => ({ allowed: true } as any)),
        500,
        { allowed: true } as any
      );
      if (quotaCheck && quotaCheck.allowed === false) {
        return NextResponse.json(
          {
            error: quotaCheck.reason,
            quota: {
              messagesUsed: quotaCheck.messagesUsed,
              messagesLimit: quotaCheck.messagesLimit,
              tokensUsed: quotaCheck.tokensUsed,
              tokensLimit: quotaCheck.tokensLimit,
            },
          },
          { status: 429 }
        );
      }
    }

    // 2. Session resolution (fast timeout / local fallback)
    if (!hasSupabaseAuth) {
      sessionId = sessionId || 'guest_session';
    } else if (!sessionId) {
      const words = messageText.trim().split(/\s+/).slice(0, 6).join(' ');
      const cleanTitle = words.length > 35 ? words.slice(0, 35) + '...' : words;
      const newSess = await withFastTimeout(
        Promise.resolve(
          supabase
            .from('chat_sessions')
            .insert({
              user_id: userId,
              title: cleanTitle || 'New Conversation',
              remember_across_chats: !!rememberAcrossChats,
            })
            .select('id')
            .single()
        ).catch(() => ({ data: null, error: true })),
        500,
        { data: null, error: true } as any
      );
      sessionId = newSess?.data?.id || `session_${Date.now()}`;
    } else {
      void supabase
        .from('chat_sessions')
        .update({ last_active_at: new Date().toISOString() })
        .eq('id', sessionId)
        .eq('user_id', userId);
    }

    // 3. Context assembly: instant when local, bounded 700ms timeout when Supabase Auth is active
    const fallbackCtx = buildFallbackPromptMessages(messageText, profileState, attachedContent);
    const ctxResult = hasSupabaseAuth
      ? await withFastTimeout(
          buildChatContext({
            userId,
            userMessage: messageText,
            sessionId,
            supabase,
            rememberAcrossChats,
            attachedContent,
          }).catch(() => fallbackCtx),
          700,
          fallbackCtx
        )
      : fallbackCtx;

    const promptMessages = [...ctxResult.messages];
    const retrievedChunkIds = ctxResult.retrievedChunkIds;
    const groundingSources = [...ctxResult.groundingSources];
    const deepLinks: Array<{ label: string; href: string }> = [];

    if (hasSupabaseAuth) {
      void supabase.from('chat_messages').insert({
        session_id: sessionId,
        user_id: userId,
        role: 'user',
        content: messageText,
        retrieved_chunk_ids: retrievedChunkIds,
      });
    }

    const providerInfo = getAIProvider();
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (eventData: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(eventData)}\n\n`));
        };

        const streamLocalReply = () => {
          const localReply = buildLocalCareerMentorReply({
            userId,
            message: messageText,
            attachedContent,
            profileState,
          });
          const combinedGrounding =
            groundingSources.length > 0 ? groundingSources : localReply.grounding;
          const combinedLinks =
            deepLinks.length > 0 ? deepLinks : localReply.deepLinks;

          sendEvent({
            type: 'meta',
            sessionId,
            provider: 'careerpilot-local',
            grounding: combinedGrounding,
            deepLinks: combinedLinks,
          });

          // Stream in crisp chunks so markdown renders immediately (<50ms total)
          const words = localReply.text.split(/(\s+)/);
          let buf = '';
          for (let i = 0; i < words.length; i++) {
            buf += words[i];
            if (buf.length >= 48 || i === words.length - 1) {
              sendEvent({ type: 'token', text: buf });
              buf = '';
            }
          }

          const latencyMs = Date.now() - startMs;
          const promptTokens = Math.round(messageText.length / 4) + 120;
          const completionTokens = Math.round(localReply.text.length / 4);

          sendEvent({
            type: 'done',
            tokens: {
              promptTokens,
              completionTokens,
              totalTokens: promptTokens + completionTokens,
            },
            latencyMs,
            costCents: 0,
          });
          controller.close();
        };

        if (!providerInfo.isConfigured || !providerInfo.provider) {
          streamLocalReply();
          return;
        }

        const provider = providerInfo.provider;
        sendEvent({
          type: 'meta',
          sessionId,
          provider: provider.name,
          grounding: groundingSources,
          deepLinks,
        });

        let accumulatedText = '';
        let pendingProposal: SensitiveActionProposal | null = null;
        let promptTokens = 0;
        let completionTokens = 0;
        let providerErrored = false;

        try {
          const aiStream = await provider.chatStream({
            messages: promptMessages,
            tools: CHAT_TOOLS_DEFINITIONS,
            temperature: 0.3,
            maxTokens: 900,
          });

          for await (const chunk of aiStream) {
            if (chunk.type === 'token' && chunk.text) {
              accumulatedText += chunk.text;
              sendEvent({ type: 'token', text: chunk.text });
            } else if (chunk.type === 'meta' && chunk.usage) {
              promptTokens = chunk.usage.promptTokens;
              completionTokens = chunk.usage.completionTokens;
            } else if (chunk.type === 'tool_call' && chunk.toolCall) {
              try {
                const args = JSON.parse(chunk.toolCall.arguments || '{}');
                const toolExecution = await executeTool(chunk.toolCall.name, args, userId, supabase);
                if (toolExecution.proposal) {
                  pendingProposal = toolExecution.proposal;
                  sendEvent({ type: 'proposal', proposal: toolExecution.proposal });
                }
              } catch {
                // ignore malformed tool call
              }
            } else if (chunk.type === 'error') {
              providerErrored = true;
            }
          }

          if (providerErrored && !accumulatedText.trim()) {
            const localFallback = buildLocalCareerMentorReply({
              userId,
              message: messageText,
              attachedContent,
              profileState,
            });
            accumulatedText = localFallback.text;
            sendEvent({ type: 'token', text: localFallback.text });
          }

          if (!promptTokens) promptTokens = Math.round(messageText.length / 4) + 250;
          if (!completionTokens) completionTokens = Math.round(accumulatedText.length / 4);

          const latencyMs = Date.now() - startMs;
          const costCents = estimateCostCents(provider.name, promptTokens, completionTokens);

          if (hasSupabaseAuth) {
            void (async () => {
              try {
                await supabase.from('chat_messages').insert({
                  session_id: sessionId,
                  user_id: userId,
                  role: 'assistant',
                  content: accumulatedText,
                  retrieved_chunk_ids: retrievedChunkIds,
                  tokens_prompt: promptTokens,
                  tokens_completion: completionTokens,
                  model: provider.name,
                  latency_ms: latencyMs,
                  cost_cents: costCents,
                  tool_results: pendingProposal ? [pendingProposal] : [],
                });
                await recordUserUsage(userId, promptTokens, completionTokens, supabase);
              } catch {
                // non-blocking
              }
            })();
          }

          sendEvent({
            type: 'done',
            tokens: {
              promptTokens,
              completionTokens,
              totalTokens: promptTokens + completionTokens,
            },
            latencyMs,
            costCents,
          });
          controller.close();
        } catch {
          if (!accumulatedText.trim()) {
            const localFallback = buildLocalCareerMentorReply({
              userId,
              message: messageText,
              attachedContent,
              profileState,
            });
            sendEvent({ type: 'token', text: localFallback.text });
          }
          sendEvent({ type: 'done', latencyMs: Date.now() - startMs });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err: unknown) {
    console.error('Unhandled error in /api/chat:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal Server Error' },
      { status: 500 }
    );
  }
}
