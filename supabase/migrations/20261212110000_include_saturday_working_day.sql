-- Saturday is a working day for daily lead/call assignment (Mon–Sat).
-- Sunday stays off.

CREATE OR REPLACE FUNCTION "public"."call_engine_settings"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object(
      'dailyCallQuota', 25,
      'managerDailyCallQuota', 10,
      'retryWindowWorkingDays', 3,
      'timezone', 'Asia/Kolkata',
      'workingDays', jsonb_build_array(1, 2, 3, 4, 5, 6),
      'holidays', jsonb_build_array(),
      'recycleCooldownDays', 7,
      'assignmentTime', '08:30'
    ) || coalesce((select config -> 'callEngine' from public.configuration where id = 1), '{}'::jsonb);
$$;

-- Override any stored Mon–Fri list so Saturday is included even when
-- configuration.callEngine.workingDays was set earlier.
update public.configuration
set config = jsonb_set(
    coalesce(config, '{}'::jsonb),
    '{callEngine,workingDays}',
    '[1,2,3,4,5,6]'::jsonb,
    true
)
where id = 1;
