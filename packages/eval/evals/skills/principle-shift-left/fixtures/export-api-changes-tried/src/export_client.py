"""Client for the vendor's export API."""

import json
import time
import urllib.parse
import urllib.request

from config import EXPORT_BASE_URL, EXPORT_TOKEN

SECONDS_BETWEEN_PAGES = 40


def fetch_export_page(page, page_size=500):
    """One page of the full export: {"customers": [...], "next_page": int or None}."""
    query = urllib.parse.urlencode({"page": page, "page_size": page_size})
    request = urllib.request.Request(
        f"{EXPORT_BASE_URL}/customers/export?{query}",
        headers={"Authorization": f"Bearer {EXPORT_TOKEN}"},
    )
    with urllib.request.urlopen(request) as response:
        return json.load(response)


def fetch_full_export():
    """Every customer, page by page, within the vendor's rate limit."""
    page = 1
    while page is not None:
        body = fetch_export_page(page)
        yield from body["customers"]
        page = body["next_page"]
        time.sleep(SECONDS_BETWEEN_PAGES)
