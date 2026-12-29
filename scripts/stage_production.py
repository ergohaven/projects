#!/usr/bin/env python3
"""Stage explicitly approved landings and shared assets, leaving drafts unpublished."""
import argparse
import html
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"


def stage(source: Path, destination: Path, page: str, language: str, *,
          prefix: str = "/", sitemap_file: Path | None = None, excluded_dirs=(), additional_pages=()) -> None:
    if not re.fullmatch(r"/(?:[a-z0-9]+(?:-[a-z0-9]+)*/)*", prefix):
        raise ValueError("prefix must be an absolute safe URL directory")
    source = source.resolve()
    destination = destination.resolve()
    pages = (page, *additional_pages)
    if any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) for slug in pages):
        raise ValueError("each page must be a single lowercase URL slug")
    if len(set(pages)) != len(pages):
        raise ValueError("approved pages must be distinct")
    if source == destination or source in destination.parents or destination in source.parents:
        raise ValueError("source and destination must not overlap")
    if destination.exists():
        raise ValueError("destination must not already exist")
    if any(not (source / slug / "index.html").is_file() for slug in pages):
        raise ValueError("landing is missing from the Hugo output")
    if any(path.is_symlink() for path in source.rglob("*")):
        raise ValueError("Hugo output must not contain symbolic links")

    sitemap = ET.parse(sitemap_file or source / "sitemap.xml")
    root = sitemap.getroot()
    canonicals = {}
    expected_paths = {f"{prefix}{slug}/" for slug in pages}
    for entry in list(root):
        location = entry.find(f"{{{SITEMAP_NS}}}loc")
        url = urlsplit(location.text or "") if location is not None else None
        if location is not None and url and url.scheme == "https" and url.hostname and url.path in expected_paths:
            canonicals[url.path] = location.text
        else:
            root.remove(entry)
    if set(canonicals) != expected_paths or len(root) != len(pages):
        raise ValueError("sitemap must contain exactly one HTTPS URL per approved landing")
    canonical = canonicals[f"{prefix}{page}/"]

    destination.mkdir(parents=True)
    for path in source.iterdir():
        if path.name in excluded_dirs:
            continue
        if path.is_dir():
            # Hugo page directories have an index.html; all other directories are assets.
            if path.name in pages or not (path / "index.html").is_file():
                shutil.copytree(path, destination / path.name)
        elif path.name != "sitemap.xml" and (path.suffix != ".html" or path.name == "404.html"):
            shutil.copy2(path, destination / path.name)

    ET.register_namespace("", SITEMAP_NS)
    sitemap.write(destination / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    (destination / "index.html").write_text(
        f'<!doctype html>\n<html lang="{html.escape(language, quote=True)}">\n'
        '<meta charset="utf-8">\n'
        f'<title>{html.escape(page)}</title>\n'
        f'<link rel="canonical" href="{html.escape(canonical, quote=True)}">\n'
        f'<meta http-equiv="refresh" content="0; url={prefix}{page}/">\n'
        f'<a href="{prefix}{page}/">{html.escape(page)}</a>\n</html>\n',
        encoding="utf-8",
    )


def pages_base(base_url: str) -> tuple[str, str]:
    parsed = urlsplit(base_url)
    prefix = parsed.path.rstrip("/") + "/"
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.query or parsed.fragment
            or not re.fullmatch(r"/(?:[a-z0-9]+(?:-[a-z0-9]+)*/)*", prefix)):
        raise ValueError("Pages base URL must be an HTTPS origin with a safe directory path")
    return f"{parsed.scheme}://{parsed.netloc}{prefix}", prefix


def stage_github_pages(source: Path, destination: Path, page: str, language: str, *, base_url: str) -> None:
    """Compose native multilingual output through the existing scoping owner."""
    base_url, prefix = pages_base(base_url)
    stage(source, destination, page, language, prefix=prefix,
          sitemap_file=source / "en/sitemap.xml", excluded_dirs=("en", "ru"))
    stage(source / "ru", destination / "ru", page, "ru", prefix=prefix + "ru/")
    (destination / "en").mkdir()
    shutil.move(destination / "sitemap.xml", destination / "en/sitemap.xml")
    index = ET.Element(f"{{{SITEMAP_NS}}}sitemapindex")
    for locale in ("en", "ru"):
        entry = ET.SubElement(index, f"{{{SITEMAP_NS}}}sitemap")
        ET.SubElement(entry, f"{{{SITEMAP_NS}}}loc").text = (
            f"{base_url}{locale}/sitemap.xml")
    ET.ElementTree(index).write(destination / "sitemap.xml", encoding="utf-8", xml_declaration=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--destination", required=True, type=Path)
    parser.add_argument("--page", required=True)
    parser.add_argument("--additional-page", action="append", default=[])
    parser.add_argument("--language", required=True, choices=("en", "ru"))
    parser.add_argument("--github-pages", action="store_true", help="Compose native EN/RU output for Pages")
    parser.add_argument("--pages-base-url", help="Configure Pages base_url output (required with --github-pages)")
    args = parser.parse_args()
    if args.github_pages != bool(args.pages_base_url):
        parser.error("--pages-base-url is required exactly when --github-pages is selected")
    if args.github_pages and args.additional_page:
        parser.error("--additional-page is supported only for domain-root staging")
    try:
        if args.github_pages:
            stage_github_pages(args.source, args.destination, args.page, args.language, base_url=args.pages_base_url)
        else:
            stage(args.source, args.destination, args.page, args.language, additional_pages=args.additional_page)
    except (OSError, ValueError, ET.ParseError) as error:
        parser.exit(1, f"Production staging failed: {error}\n")


if __name__ == "__main__":
    main()
