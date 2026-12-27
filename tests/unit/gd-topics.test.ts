import { describe, it, expect } from 'vitest';
import { GD_TOPICS_CATALOG, pickRandomTopic } from '@/lib/gd/topicsCatalog';

describe('GD Topics Catalog & Random Picker', () => {
  it('contains 32 unique topics across all 5 categories including Remote Work vs Office Collaboration', () => {
    expect(GD_TOPICS_CATALOG).toHaveLength(32);

    const titles = GD_TOPICS_CATALOG.map((t) => t.title.toLowerCase());
    expect(new Set(titles).size).toBe(32);

    const categories = new Set(GD_TOPICS_CATALOG.map((t) => t.category));
    expect(categories).toEqual(
      new Set(['Technology & AI', 'Workplace & Careers', 'Education', 'Society & India', 'Abstract'])
    );

    const remoteTopic = GD_TOPICS_CATALOG.find((t) =>
      t.title.includes('Remote Work vs Office Collaboration')
    );
    expect(remoteTopic).toBeDefined();
    expect(remoteTopic?.stance_a_label).toBeTruthy();
    expect(remoteTopic?.stance_b_label).toBeTruthy();
  });

  it('avoids recently used topics in random picker', () => {
    const recent = GD_TOPICS_CATALOG.slice(0, 5).map((t) => t.title);
    for (let i = 0; i < 10; i++) {
      const picked = pickRandomTopic(GD_TOPICS_CATALOG, recent);
      expect(picked).not.toBeNull();
      expect(recent).not.toContain(picked!.title);
    }
  });
});
