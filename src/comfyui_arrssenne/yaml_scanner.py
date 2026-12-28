"""Fast YAML wildcard scanner for comfyui-Arrssenne.

Scans subdirectories of the wildcard root folder (e.g. Best/, Krea2/, Other/,
Sort/) and extracts each file's key hierarchy (1, 2, 3+ levels) without
loading the full YAML prompt lists into memory. Pure Python, testable outside
ComfyUI.
"""

import os
import re
import threading

DEFAULT_WILDCARD_ROOT = r"E:\models\wildcards comfyui\###Wildcard"

_CACHE_LOCK = threading.Lock()
# Maps full_path -> (mtime_ns, size, parsed_entries_list)
_FILE_CACHE = {}

_ROUTES_REGISTERED = False
_KEY_LINE_RE = re.compile(r"""^(['"]?)([^:'"]+)\1\s*:""")


def _parse_yaml_tree(file_path):
    """Stream a YAML file and return a list of root nodes:
    [{"key": str, "children": [...]}].

    Uses an indentation stack plus a list-item guard so prompt lines (including
    wrapped continuations containing colons) are never mistaken for YAML keys.
    """
    roots = []
    stack = []  # list of (indent_width, node_dict)
    list_indent = None

    with open(file_path, "r", encoding="utf-8-sig", errors="replace") as f:
        for raw_line in f:
            stripped = raw_line.strip()
            if not stripped or stripped.startswith("#"):
                continue

            expanded = raw_line.expandtabs(4)
            lstripped = expanded.lstrip(" ")
            indent = len(expanded) - len(lstripped)

            if lstripped.startswith("- ") or lstripped == "-":
                if list_indent is None or indent < list_indent:
                    list_indent = indent
                continue

            if list_indent is not None:
                if indent > list_indent:
                    continue
                list_indent = None

            m = _KEY_LINE_RE.match(lstripped)
            if not m:
                continue
            key = m.group(2).strip()
            if not key:
                continue

            # Ignore inline values that are not mappings/lists only if they appear
            # deeper inside a known leaf prompt continuation (handled above).
            node = {"key": key, "children": []}
            while stack and stack[-1][0] >= indent:
                stack.pop()

            if not stack:
                roots.append(node)
            else:
                parent = stack[-1][1]
                # Deduplicate sibling keys if repeated
                existing = next((c for c in parent["children"] if c["key"] == key), None)
                if existing is not None:
                    node = existing
                else:
                    parent["children"].append(node)
            stack.append((indent, node))

    return roots


def _flatten_entries(root_node):
    """Build backwards-compatible metadata and nested group info for one root key."""
    rk = root_node["key"]
    level1_nodes = root_node["children"]
    sub_keys = [c["key"] for c in level1_nodes]
    nested_groups = {}
    leaf_tokens = []
    has_nested = False

    def _walk(prefix, node):
        if not node["children"]:
            leaf_tokens.append(prefix)
            return
        for child in node["children"]:
            _walk(f"{prefix}/{child['key']}", child)

    if not level1_nodes:
        leaf_tokens.append(rk)
    else:
        for c1 in level1_nodes:
            if c1["children"]:
                has_nested = True
                # Preserve exact order of themes/sub-subgroups under each level-1 key
                themes = []
                def _collect_sub(sub_prefix, n):
                    if not n["children"]:
                        themes.append(sub_prefix)
                        return
                    for ch in n["children"]:
                        _collect_sub(f"{sub_prefix}/{ch['key']}", ch)
                for c2 in c1["children"]:
                    _collect_sub(c2["key"], c2)
                nested_groups[c1["key"]] = themes
            _walk(f"{rk}/{c1['key']}", c1)

    return {
        "root_key": rk,
        "sub_keys": sub_keys,
        "nested_groups": nested_groups,
        "has_nested": has_nested,
        "tokens": leaf_tokens,
    }


def _get_cached_yaml_entries(file_path):
    st = os.stat(file_path)
    sig = (st.st_mtime_ns, st.st_size)
    with _CACHE_LOCK:
        cached = _FILE_CACHE.get(file_path)
        if cached and cached[0] == sig[0] and cached[1] == sig[1]:
            return cached[2]

    roots = _parse_yaml_tree(file_path)
    entries = [_flatten_entries(r) for r in roots]
    with _CACHE_LOCK:
        _FILE_CACHE[file_path] = (sig[0], sig[1], entries)
    return entries


def resolve_wildcard_root(root_dir=None):
    """Return the effective wildcard root directory to scan."""
    if root_dir:
        return root_dir
    if os.path.isdir(DEFAULT_WILDCARD_ROOT):
        return DEFAULT_WILDCARD_ROOT
    try:
        import nodes as comfy_nodes

        impact_cls = comfy_nodes.NODE_CLASS_MAPPINGS.get("ImpactWildcardProcessor")
        if impact_cls is not None:
            import inspect

            mod_file = inspect.getfile(impact_cls)
            # .../modules/impact/impact_pack.py -> .../wildcards/###Wildcard
            pack_dir = os.path.dirname(os.path.dirname(os.path.dirname(mod_file)))
            candidate = os.path.join(pack_dir, "wildcards", "###Wildcard")
            if os.path.isdir(candidate):
                return os.path.realpath(candidate)
    except Exception:
        pass
    return DEFAULT_WILDCARD_ROOT


def scan_wildcard_yamls(root_dir=None):
    """Scan subdirectories of `root_dir` for .yaml/.yml wildcard files.

    Returns a JSON-serializable dict with root, exists, folders and items.
    Each item exposes:
      - folder, file, label, rel, root_key
      - sub_keys (level 1, e.g. best-small .. best-huge or wallpaper/prompts)
      - nested_groups (dict level1 -> [level2, ...], empty for 2-level files)
      - has_nested (bool)
      - tokens (all leaf Impact Pack wildcard keys without surrounding __)
    """
    root = resolve_wildcard_root(root_dir)
    if not os.path.isdir(root):
        return {"root": root, "exists": False, "folders": [], "items": []}

    folders = set()
    items = []

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort(key=str.lower)
        rel_dir = os.path.relpath(dirpath, root)
        folder_name = "(racine)" if rel_dir == "." else rel_dir.replace("\\", "/")

        for fn in sorted(filenames, key=str.lower):
            if not fn.lower().endswith((".yaml", ".yml")):
                continue
            full_path = os.path.join(dirpath, fn)
            rel_file = os.path.relpath(full_path, root).replace("\\", "/")
            stem = os.path.splitext(fn)[0]
            try:
                parsed = _get_cached_yaml_entries(full_path)
            except OSError:
                continue
            if not parsed:
                continue

            folders.add(folder_name)
            for entry in parsed:
                rk = entry["root_key"]
                label = stem if len(parsed) == 1 else f"{stem} — {rk}"
                items.append(
                    {
                        "folder": folder_name,
                        "file": fn,
                        "label": label,
                        "rel": rel_file,
                        "root_key": rk,
                        "sub_keys": entry["sub_keys"],
                        "nested_groups": entry["nested_groups"],
                        "has_nested": entry["has_nested"],
                        "tokens": entry["tokens"],
                    }
                )

    sorted_folders = sorted(folders, key=str.lower)
    return {"root": root, "exists": True, "folders": sorted_folders, "items": items}


def register_wildcard_routes():
    """Register GET /arrssenne/wildcard_yamls on ComfyUI's PromptServer once."""
    global _ROUTES_REGISTERED
    if _ROUTES_REGISTERED:
        return True
    try:
        from aiohttp import web
        from server import PromptServer
    except Exception:
        return False

    server = getattr(PromptServer, "instance", None)
    routes = getattr(server, "routes", None)
    if routes is None:
        return False

    @routes.get("/arrssenne/wildcard_yamls")
    async def _arrssenne_wildcard_yamls(request):
        data = scan_wildcard_yamls()
        return web.json_response(data)

    _ROUTES_REGISTERED = True
    return True
