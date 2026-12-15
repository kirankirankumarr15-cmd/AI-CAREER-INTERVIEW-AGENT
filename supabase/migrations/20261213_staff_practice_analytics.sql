-- Allow staff to read practice attempts only for the institution and department
-- scopes granted by server-assigned organization memberships.
DROP POLICY IF EXISTS "Students and admins view practice attempts" ON public.practice_attempts;

CREATE POLICY "Students and scoped staff view practice attempts"
  ON public.practice_attempts FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1
      FROM public.organization_members AS staff
      JOIN public.profiles AS student ON student.id = practice_attempts.user_id
      WHERE staff.user_id = auth.uid()
        AND COALESCE(staff.is_active, TRUE)
        AND (
          staff.role = 'super_admin'
          OR (
            COALESCE(staff.organization_id, staff.org_id) = student.organization_id
            AND (
              staff.role IN ('institution_admin', 'admin', 'tpo', 'hod')
              OR (
                staff.role IN ('department_coordinator', 'faculty')
                AND staff.department_id = student.department_id
              )
            )
          )
        )
    )
  );
