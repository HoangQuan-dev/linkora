-- Set while a message or a decision of this conversation is handled, so a second one waits for it.
-- A time and not a flag: a service that stops halfway must not block the conversation for good.
alter table public.conversations add column busy_until timestamptz;
