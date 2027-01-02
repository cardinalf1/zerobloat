-- Starting a module with big files could take longer than the 8 seconds a signed-in person's request gets, and was cancelled (2.27.1).
-- The API applies a function's own limit to the whole request. svc_maker_take hands the same files to the maker.
alter function public.maker_start(jsonb, jsonb) set statement_timeout = '60s';
alter function public.svc_maker_take(text, uuid) set statement_timeout = '60s';
