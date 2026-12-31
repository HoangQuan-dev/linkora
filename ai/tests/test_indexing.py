import asyncio

import httpx
from conftest import SERVICE, block, service, snapshot
from test_knowledge import pdf

from linkora_ai.indexing import build_index, find_knowledge

STATUS = "select status from knowledge_indexes where page_id = %(page)s"
CHUNKS = "select count(*) from knowledge_chunks where page_id = %(page)s"
VECTORS = "select count(embedding) from knowledge_chunks where page_id = %(page)s"


def long_page():
    topics = ["Hoàn tiền trong 7 ngày nếu trời mưa bão.", "Trang phục cô dâu do studio chuẩn bị.", "Ảnh in khổ lớn 60x90."]
    filler = "Nội dung giới thiệu chung về studio và đội ngũ. " * 35
    texts = [block("text", {"title": f"Phần {i}", "body": filler}) for i in range(18)]
    return snapshot(*texts, *[block("text", {"title": "", "body": topic}) for topic in topics])


async def test_short_knowledge_is_kept_whole_without_vectors(pool, models, page):
    version = page.publish()
    await build_index(pool, models, page.id, [])
    assert page.value(STATUS) == "ready" and page.value(VECTORS) == 0
    chunks = await find_knowledge(pool, models, page.id, version, "bất kỳ")
    assert SERVICE in [chunk.block_id for chunk in chunks] and len(chunks) == page.value(CHUNKS)


async def test_long_knowledge_is_searched_also_without_accents(pool, models, page):
    version = page.publish(long_page())
    await build_index(pool, models, page.id, [])
    assert page.value(VECTORS) == page.value(CHUNKS) > 18
    chunks = await find_knowledge(pool, models, page.id, version, "hoan tien khi mua bao")
    assert len(chunks) == 8 and "Hoàn tiền" in chunks[0].text


async def test_knowledge_of_another_version_or_page_is_never_returned(pool, models, make_page):
    page, other = make_page(), make_page()
    version = page.publish()
    await build_index(pool, models, page.id, [])
    other_version = other.publish(snapshot(service("9.000.000đ")))
    await build_index(pool, models, other.id, [])
    assert "9.000.000đ" not in "".join(chunk.text for chunk in await find_knowledge(pool, models, page.id, version, "giá"))
    assert await find_knowledge(pool, models, page.id, other_version, "giá") is None
    page.publish(snapshot(service("6.000.000đ")))
    assert await find_knowledge(pool, models, page.id, version, "giá") is None


async def test_a_slow_older_run_does_not_replace_a_newer_one(pool, models, page):
    page.publish(long_page())
    started, release = asyncio.Event(), asyncio.Event()

    class SlowModels(type(models)):
        async def embed_documents(self, texts):
            started.set()
            await release.wait()
            return await super().embed_documents(texts)

    slow = asyncio.create_task(build_index(pool, SlowModels(), page.id, []))
    await started.wait()
    version = page.publish(snapshot(service("6.000.000đ")))
    await build_index(pool, models, page.id, [])
    release.set()
    await slow
    chunks = await find_knowledge(pool, models, page.id, version, "giá")
    assert "6.000.000đ" in "".join(chunk.text for chunk in chunks) and len(chunks) == page.value(CHUNKS)


async def test_a_failed_run_is_reported(pool, models, page):
    version = page.publish(long_page())

    class BrokenModels(type(models)):
        async def embed_documents(self, texts):
            raise RuntimeError("no connection")

    await build_index(pool, BrokenModels(), page.id, [])
    assert page.value(STATUS) == "failed"
    assert await find_knowledge(pool, models, page.id, version, "giá") is None


async def test_a_page_without_the_ai_block_is_not_indexed(pool, models, page):
    page.publish()
    await build_index(pool, models, page.id, [])
    page.publish(snapshot(ai=False))
    await build_index(pool, models, page.id, [])
    assert page.value(STATUS) is None and page.value(CHUNKS) == 0


async def test_one_unreadable_file_does_not_affect_the_rest(pool, models, page, monkeypatch):
    version = page.publish()
    good, bad = page.add_file("good.pdf", 1), page.add_file("scan.pdf", 2)
    files = {"/good": pdf("Album printing takes 14 days"), "/bad": pdf("")}
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=files[request.url.path]))
    urls = [{"id": good, "url": "http://files/good"}, {"id": bad, "url": "http://files/bad"}]
    await build_index(pool, models, page.id, urls, transport=transport)
    assert page.value(STATUS) == "ready"
    chunks = await find_knowledge(pool, models, page.id, version, "album")
    assert [chunk.page_number for chunk in chunks if chunk.file_id == good] == [1]
    states = page.db.execute("select name, status, error from knowledge_files where page_id = %s order by slot", (page.id,))
    assert states.fetchall() == [("good.pdf", "ready", None), ("scan.pdf", "failed", "no_text")]


async def test_files_of_another_page_are_ignored(pool, models, make_page):
    page, other = make_page(), make_page()
    page.publish()
    foreign = other.add_file("secret.pdf")
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=pdf("secret")))
    await build_index(pool, models, page.id, [{"id": foreign, "url": "http://files/x"}], transport=transport)
    assert other.value("select status from knowledge_files where page_id = %(page)s") == "waiting"


async def test_a_file_without_a_link_waits_for_the_next_run(pool, models, page):
    page.publish()
    page.add_file("new.pdf")
    await build_index(pool, models, page.id, [])
    assert page.value("select status from knowledge_files where page_id = %(page)s") == "waiting"


async def test_answers_go_on_while_the_same_version_is_read_again(pool, models, page):
    version = page.publish()
    await build_index(pool, models, page.id, [])
    file = page.add_file("terms.pdf")
    during = []

    async def serve(request):
        during.append(await find_knowledge(pool, models, page.id, version, "giá"))
        return httpx.Response(200, content=pdf("Album printing takes 14 days"))

    urls = [{"id": file, "url": "http://files/a"}]
    await build_index(pool, models, page.id, urls, transport=httpx.MockTransport(serve))
    assert during[0] and page.value(STATUS) == "ready"
    assert file in [chunk.file_id for chunk in await find_knowledge(pool, models, page.id, version, "album")]


async def test_a_failed_repeat_keeps_the_old_knowledge(pool, models, page, monkeypatch):
    version = page.publish()
    await build_index(pool, models, page.id, [])
    file = page.add_file("long.pdf")

    class BrokenModels(type(models)):
        async def embed_documents(self, texts):
            raise RuntimeError("no connection")

    monkeypatch.setattr("linkora_ai.indexing.SHORT_TOKENS", 0)
    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=pdf("text")))
    await build_index(pool, BrokenModels(), page.id, [{"id": file, "url": "http://files/a"}], transport=transport)
    assert page.value(STATUS) == "ready" and await find_knowledge(pool, models, page.id, version, "giá")
    # The file is not part of the knowledge, so it is not shown as read
    assert page.value("select status from knowledge_files where page_id = %(page)s") == "waiting"
