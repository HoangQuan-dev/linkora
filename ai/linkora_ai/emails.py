"""Tells owners about new requests. What the visitor wrote stays in the inbox and never goes into an email."""

import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import unquote, urlsplit

from psycopg_pool import AsyncConnectionPool

from .config import Settings

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 10


def _write(settings: Settings, to: str, title: str, count: int) -> EmailMessage:
    link = f"{settings.site_url.rstrip('/')}/?section=leads"
    message = EmailMessage()
    message["From"] = settings.email_from
    message["To"] = to
    message["Subject"] = f"Linkora: {count} yêu cầu mới / {count} new {'request' if count == 1 else 'requests'}"
    message.set_content(
        f"Trang {title} có {count} yêu cầu mới. Xem tại:\n{link}\n\n"
        f"Your page {title} has {count} new {'request' if count == 1 else 'requests'}. Read more at:\n{link}\n"
    )
    return message


def _send(smtp_url: str, message: EmailMessage) -> None:
    server = urlsplit(smtp_url)
    tls = ssl.create_default_context()
    if server.scheme == "smtps":
        connection = smtplib.SMTP_SSL(server.hostname, server.port or 465, timeout=TIMEOUT_SECONDS, context=tls)
    else:
        connection = smtplib.SMTP(server.hostname, server.port or 587, timeout=TIMEOUT_SECONDS)
    with connection:
        if server.username:
            if server.scheme == "smtp":
                # Fails when the server has no encryption, so the password is never sent in the open
                connection.starttls(context=tls)
            connection.login(unquote(server.username), unquote(server.password or ""))
        connection.send_message(message)


async def send_lead_emails(pool: AsyncConnectionPool, settings: Settings) -> None:
    """One email for each page with requests its owner does not know about. A failed one is tried again on a later call."""
    if settings.smtp_url is None:
        return
    async with pool.connection() as db:
        waiting = await (await db.execute("select email, title, new_leads, lead_ids from claim_lead_emails()")).fetchall()
    for page in waiting:
        try:
            message = _write(settings, page["email"], " ".join(page["title"].split()), page["new_leads"])
            await asyncio.to_thread(_send, settings.smtp_url.get_secret_value(), message)
        except Exception:
            log.exception("An email about new requests could not be sent")
            continue
        async with pool.connection() as db:
            await db.execute("update leads set emailed_at = now() where id = any(%s)", (page["lead_ids"],))
