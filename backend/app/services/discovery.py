from typing import Any
import httpx


def _format_ms(ms: Any) -> str:
    try:
        secs = int(ms) // 1000
    except (TypeError, ValueError):
        return ""
    if secs <= 0:
        return ""
    mins = secs // 60
    rem = secs % 60
    if mins >= 60:
        hrs = mins // 60
        m = mins % 60
        return f"{hrs}h {m:02d}m"
    return f"{mins} min" if mins > 0 else f"{rem} sec"


def _format_sec(secs: Any) -> str:
    try:
        s = int(secs)
    except (TypeError, ValueError):
        return ""
    if s <= 0:
        return ""
    mins = s // 60
    rem = s % 60
    return f"{mins}:{rem:02d}"


def search_podcasts(
    query: str, country: str = "FR", limit: int = 8
) -> list[dict[str, Any]]:
    """Search real podcasts & episodes via Apple iTunes Search API."""
    results: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    with httpx.Client(timeout=12) as client:
        for entity in ("podcastEpisode", "podcast"):
            try:
                r = client.get(
                    "https://itunes.apple.com/search",
                    params={
                        "term": query,
                        "media": "podcast",
                        "entity": entity,
                        "country": country,
                        "limit": limit,
                    },
                )
                r.raise_for_status()
                items = r.json().get("results", [])
            except Exception:
                items = []

            for item in items:
                url = (
                    item.get("trackViewUrl")
                    or item.get("collectionViewUrl")
                    or ""
                ).strip()
                title = (
                    item.get("trackName")
                    or item.get("collectionName")
                    or ""
                ).strip()
                creator = (
                    item.get("collectionName")
                    or item.get("artistName")
                    or "Podcast"
                ).strip()
                if not url or not title or url in seen_urls:
                    continue
                seen_urls.add(url)
                results.append(
                    {
                        "id": f"pod_{len(results) + 1}",
                        "kind": "podcast",
                        "title": title,
                        "creator": creator,
                        "url": url,
                        "source": "Apple Podcasts",
                        "artwork_url": (
                            item.get("artworkUrl600")
                            or item.get("artworkUrl160")
                            or item.get("artworkUrl100")
                            or ""
                        ),
                        "preview_url": (item.get("previewUrl") or "").strip(),
                        "duration_label": _format_ms(item.get("trackTimeMillis")),
                        "genre": (item.get("primaryGenreName") or "Podcast").strip(),
                    }
                )
                if len(results) >= limit:
                    return results
    return results


def search_music(
    query: str, country: str = "FR", limit: int = 8
) -> list[dict[str, Any]]:
    """Search real music tracks via Deezer Public API with Apple Music fallback."""
    results: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    with httpx.Client(timeout=12) as client:
        # 1. Deezer public search (rich artist, track, cover, 30s preview, link)
        try:
            r = client.get(
                "https://api.deezer.com/search",
                params={"q": query, "limit": limit},
            )
            r.raise_for_status()
            for item in r.json().get("data", []):
                url = (item.get("link") or "").strip()
                title = (item.get("title") or "").strip()
                artist = (
                    (item.get("artist") or {}).get("name") or "Artist"
                ).strip()
                if not url or not title or url in seen_urls:
                    continue
                seen_urls.add(url)
                results.append(
                    {
                        "id": f"mus_{len(results) + 1}",
                        "kind": "music",
                        "title": title,
                        "creator": artist,
                        "url": url,
                        "source": "Deezer",
                        "artwork_url": (
                            (item.get("album") or {}).get("cover_medium")
                            or (item.get("album") or {}).get("cover")
                            or ""
                        ),
                        "preview_url": (item.get("preview") or "").strip(),
                        "duration_label": _format_sec(item.get("duration")),
                        "genre": "Music",
                    }
                )
        except Exception:
            pass

        # 2. Apple Music fallback if needed
        if len(results) < limit:
            try:
                r = client.get(
                    "https://itunes.apple.com/search",
                    params={
                        "term": query,
                        "media": "music",
                        "entity": "song",
                        "country": country,
                        "limit": limit,
                    },
                )
                r.raise_for_status()
                for item in r.json().get("results", []):
                    url = (item.get("trackViewUrl") or "").strip()
                    title = (item.get("trackName") or "").strip()
                    artist = (item.get("artistName") or "Artist").strip()
                    if not url or not title or url in seen_urls:
                        continue
                    seen_urls.add(url)
                    results.append(
                        {
                            "id": f"mus_{len(results) + 1}",
                            "kind": "music",
                            "title": title,
                            "creator": artist,
                            "url": url,
                            "source": "Apple Music",
                            "artwork_url": (item.get("artworkUrl100") or "").strip(),
                            "preview_url": (item.get("previewUrl") or "").strip(),
                            "duration_label": _format_ms(item.get("trackTimeMillis")),
                            "genre": (item.get("primaryGenreName") or "Music").strip(),
                        }
                    )
                    if len(results) >= limit:
                        break
            except Exception:
                pass

    return results[:limit]
