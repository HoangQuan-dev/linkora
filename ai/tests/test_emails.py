import asyncio
import email
import uuid
from email.policy import default

import pytest
from conftest import DATABASE_URL

from linkora_ai.config import Settings
from linkora_ai.emails import send_lead_emails


class Mailbox:
    """A mail server that keeps what it receives."""

    def __init__(self):
        self.emails = []
        self.envelopes = []

    async def serve(self, reader, writer):
        async def reply(line):
            writer.write(line.encode() + b"\r\n")
            await writer.drain()

        await reply("220 test")
        while line := (await reader.readline()).decode().strip():
            command = line[:4].upper()
            if command == "RCPT":
                self.envelopes.append(line)
            if command == "DATA":
                await reply("354 go on")
                self.emails.append(email.message_from_bytes(await reader.readuntil(b"\r\n.\r\n"), policy=default))
            await reply("221 bye" if command == "QUIT" else "250 ok")
            if command == "QUIT":
                break
        writer.close()


@pytest.fixture
async def mailbox(page):
    # Requests of the demo or of other tests are not for this mailbox
    page.db.execute("update leads set emailed_at = now() where emailed_at is null")
    box = Mailbox()
    async with await asyncio.start_server(box.serve, "127.0.0.1", 0) as server:
        box.url = f"smtp://127.0.0.1:{server.sockets[0].getsockname()[1]}"
        yield box


def settings(smtp_url):
    token = "test-token-for-the-local-service"
    options = {"smtp_url": smtp_url, "email_from": "Linkora <no-reply@example.com>", "site_url": "https://linkora.example"}
    return Settings(_env_file=None, database_url=DATABASE_URL, ai_service_token=token, ai_fake_models=True, **options)


def add_lead(page, name="Mai"):
    page.db.execute(
        "insert into leads (page_id, confirmation_id, answers, name, contact) values (%s, %s, '[]', %s, '0901234567')",
        (page.id, uuid.uuid4(), name),
    )


UNSENT = "select count(*) from leads where page_id = %(page)s and emailed_at is null"


async def test_the_owner_gets_one_email_without_the_visitors_details(pool, page, mailbox):
    page.db.execute("update pages set title = %s where id = %s", ("Lan\r\nBcc: x@example.com", page.id))
    add_lead(page)
    add_lead(page)
    await send_lead_emails(pool, settings(mailbox.url))
    [message] = mailbox.emails
    assert message["To"] == f"{page.id}@example.com" and message["Bcc"] is None and len(mailbox.envelopes) == 1
    text = message["Subject"] + message.get_content()
    assert "2 yêu cầu mới" in text and "2 new requests" in text and "https://linkora.example/?section=leads" in text
    assert "Mai" not in text and "0901234567" not in text
    assert page.value(UNSENT) == 0


async def test_a_failed_email_is_sent_later(pool, page, mailbox):
    add_lead(page)
    await send_lead_emails(pool, settings("smtp://127.0.0.1:1"))
    assert page.value(UNSENT) == 1
    page.db.execute("update leads set email_tried_at = now() - interval '2 minutes' where page_id = %s", (page.id,))
    await send_lead_emails(pool, settings(mailbox.url))
    assert len(mailbox.emails) == 1 and page.value(UNSENT) == 0


async def test_without_a_mail_server_nothing_is_tried(pool, page, mailbox):
    add_lead(page)
    await send_lead_emails(pool, settings(None))
    assert page.value("select email_attempts from leads where page_id = %(page)s") == 0


async def test_a_password_is_never_sent_without_encryption(pool, page, mailbox):
    add_lead(page)
    await send_lead_emails(pool, settings(mailbox.url.replace("smtp://", "smtp://user:secret@")))
    assert mailbox.emails == [] and page.value(UNSENT) == 1


def test_a_mail_server_needs_a_sender():
    with pytest.raises(ValueError, match="EMAIL_FROM"):
        Settings(_env_file=None, database_url="x", ai_service_token="t" * 20, ai_fake_models=True, smtp_url="smtp://127.0.0.1")
