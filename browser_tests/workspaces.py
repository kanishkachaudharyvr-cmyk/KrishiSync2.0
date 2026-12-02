"""Run explicitly against a fixture-issuer Vite build; commerce responses use real FastAPI."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect
from tests.test_workspace import workspace


def test_three_role_workspaces(workspace):
    client,identity=workspace
    dist=Path(".test-tools/browser-dist").resolve()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL","msedge"))
        for role in ("farmer","buyer","consumer"):
            token=identity()["Authorization"].split()[1]
            page=browser.new_page()
            def route_request(route):
                url=urlsplit(route.request.url)
                if url.hostname=="issuer.invalid":
                    return route.fulfill(json={"access_token":token})
                if url.path.startswith("/api/"):
                    response=client.request(route.request.method,url.path,headers=route.request.headers,
                                            content=route.request.post_data)
                    return route.fulfill(status=response.status_code,content_type="application/json",body=response.content)
                file=(dist/(url.path.strip("/") or "index.html")).resolve()
                assert file.is_relative_to(dist)
                return route.fulfill(path=file)
            page.route("**/*",route_request)
            page.goto("https://pilot.test/")
            page.get_by_label("Email",exact=True).fill("fixture@example.invalid")
            page.get_by_label("Password",exact=True).fill("fixture")
            page.get_by_role("button",name="Sign in").click()
            page.get_by_label("Enrollment role").select_option(role)
            page.get_by_role("button",name="Confirm enrollment").click()
            expect(page.get_by_text("Enrollment confirmed.",exact=True)).to_be_visible()
            page.get_by_role("button",name="Load my actions").click()
            action={"farmer":"list agreements","buyer":"list agreements","consumer":"browse produce"}[role]
            page.get_by_label("Trade action",exact=True).select_option(action)
            page.get_by_role("button",name="Run query").click()
            expect(page.get_by_text("[]",exact=True)).to_be_visible()
            page.close()
        browser.close()
