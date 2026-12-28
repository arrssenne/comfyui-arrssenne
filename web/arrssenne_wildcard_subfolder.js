// comfyui-Arrssenne — "Wildcard prompt + subfolder" :
// 1. Un nouveau nœud démarre avec control_after_generate = randomize (un workflow
//    sauvegardé garde son propre réglage).
// 2. Sélecteur visuel intégré qui interroge /arrssenne/wildcard_yamls (scan des
//    sous-dossiers Best / Krea2 / Other / Sort de E:\models\wildcards comfyui\###Wildcard),
//    gère 2 et 3+ niveaux (ex. Best/best-medium et Sort/best-medium/supergirl ou *),
//    et construit automatiquement : { __yaml-1/...__ | __yaml-2/...__ | ... }
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const TARGET = "ArrssenneWildcardWithSubfolder";
const TOKEN_RE = /__([\w.\-+/*\\]+?)__/g;
const STYLE_ID = "arrssenne-yaml-picker-style";

function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
        .ars-yp {
            box-sizing: border-box;
            width: 100%;
            height: 100%;
            min-height: 240px;
            display: flex;
            flex-direction: column;
            gap: 6px;
            padding: 8px;
            border-radius: 6px;
            border: 1px solid #3c3450;
            background: #17151f;
            color: #e8e4f0;
            font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif;
            font-size: 11px;
            overflow: hidden;
        }
        .ars-yp * { box-sizing: border-box; }
        .ars-yp-bar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px;
        }
        .ars-yp-btn {
            border: 1px solid #443b5c;
            background: #231f30;
            color: #d8d2e6;
            border-radius: 4px;
            padding: 3px 8px;
            font-size: 11px;
            cursor: pointer;
            line-height: 1.3;
        }
        .ars-yp-btn:hover { background: #312a44; border-color: #7c5cbf; }
        .ars-yp-btn.active {
            background: #5b3a99;
            border-color: #9b78e0;
            color: #fff;
            font-weight: 600;
        }
        .ars-yp-btn.sub-active {
            background: #1f5c43;
            border-color: #3da87b;
            color: #fff;
            font-weight: 600;
        }
        .ars-yp-btn.theme-chip {
            padding: 2px 6px;
            font-size: 10px;
        }
        .ars-yp-btn.theme-active {
            background: #3d2c68;
            border-color: #a98be8;
            color: #fff;
            font-weight: 600;
        }
        .ars-yp-btn.refresh {
            margin-left: auto;
            padding: 3px 7px;
        }
        .ars-yp-subbar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 3px;
            padding: 4px;
            border-radius: 4px;
            background: #1d1a27;
            border: 1px solid #2e293d;
        }
        .ars-yp-themebar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 3px;
            padding: 4px;
            border-radius: 4px;
            background: #1a1724;
            border: 1px solid #352d49;
            max-height: 92px;
            overflow-y: auto;
        }
        .ars-yp-sublabel {
            font-size: 10px;
            color: #a39ab8;
            margin-right: 3px;
        }
        .ars-yp-list {
            flex: 1 1 auto;
            min-height: 76px;
            max-height: 200px;
            overflow-y: auto;
            border: 1px solid #2b2638;
            border-radius: 4px;
            background: #121018;
            padding: 3px;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .ars-yp-row {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 4px 6px;
            border-radius: 4px;
            cursor: pointer;
            user-select: none;
        }
        .ars-yp-row:hover { background: #211d2e; }
        .ars-yp-row.checked { background: #26362e; }
        .ars-yp-row input[type="checkbox"] {
            margin: 0;
            accent-color: #4cc08e;
            cursor: pointer;
            flex-shrink: 0;
        }
        .ars-yp-name {
            flex: 1 1 auto;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .ars-yp-key {
            color: #9e95b5;
            font-size: 10px;
            margin-left: 4px;
        }
        .ars-yp-badge {
            font-size: 9px;
            padding: 1px 5px;
            border-radius: 3px;
            background: #2f2842;
            color: #cbbaf0;
            flex-shrink: 0;
        }
        .ars-yp-badge.nested {
            background: #214034;
            color: #8ee0bc;
        }
        .ars-yp-select {
            background: #201c2b;
            color: #e8e4f0;
            border: 1px solid #3f3657;
            border-radius: 3px;
            font-size: 10px;
            padding: 1px 3px;
            max-width: 120px;
            flex-shrink: 0;
        }
        .ars-yp-foot {
            display: flex;
            align-items: center;
            gap: 5px;
            font-size: 10px;
            color: #a9a1bd;
        }
        .ars-yp-count {
            margin-right: auto;
            color: #79d8ae;
            font-weight: 600;
        }
        .ars-yp-empty {
            padding: 10px 8px;
            color: #9e95b5;
            text-align: center;
        }
    `;
    document.head.appendChild(style);
}

function parseTokensFromText(text) {
    const out = [];
    const s = String(text || "");
    TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = TOKEN_RE.exec(s)) !== null) {
        const tok = m[1].trim().replace(/\\/g, "/");
        if (tok && !out.includes(tok)) out.push(tok);
    }
    return out;
}

function buildChoiceExpression(tokens) {
    if (!tokens.length) return "";
    return `{ ${tokens.map((t) => `__${t}__`).join(" | ")} }`;
}

function splitToken(tok) {
    const parts = String(tok || "").split("/").filter(Boolean);
    return {
        root: parts[0] || "",
        sub1: parts[1] || "",
        sub2: parts.slice(2).join("/"),
    };
}

function getTokensForItem(item, selected) {
    const rkLow = item.root_key.toLowerCase();
    return selected.filter((t) => splitToken(t).root.toLowerCase() === rkLow);
}

function getSharedSubKeys(items) {
    const multi = items.filter((it) => (it.sub_keys || []).length > 1);
    if (!multi.length) return [];
    const seen = new Set();
    const out = [];
    for (const it of multi) {
        for (const sk of it.sub_keys) {
            if (!seen.has(sk)) {
                seen.add(sk);
                out.push(sk);
            }
        }
    }
    return out;
}

function getThemesForItem(item, sub1) {
    const groups = item.nested_groups || {};
    if (sub1 && Array.isArray(groups[sub1]) && groups[sub1].length) {
        return groups[sub1];
    }
    const keys = Object.keys(groups);
    if (keys.length && Array.isArray(groups[keys[0]])) {
        return groups[keys[0]];
    }
    return [];
}

function getSharedThemes(items, activeSubKey) {
    const nested = items.filter((it) => it.has_nested);
    if (!nested.length) return [];
    const seen = new Set();
    const out = [];
    for (const it of nested) {
        for (const th of getThemesForItem(it, activeSubKey)) {
            if (!seen.has(th)) {
                seen.add(th);
                out.push(th);
            }
        }
    }
    return out;
}

function mountYamlPicker(node) {
    if (node._arsYamlPickerMounted) return;
    const textWidget = node.widgets?.find((w) => w.name === "text");
    if (!textWidget) return;
    node._arsYamlPickerMounted = true;

    ensureStyles();

    const state = {
        data: { root: "", exists: true, folders: [], items: [] },
        activeFolder: "__ALL__",
        activeSubKey: "",
        perItemSubKey: new Map(),
        loading: false,
        error: "",
    };

    const root = document.createElement("div");
    root.className = "ars-yp";
    // Empêche la molette de zoomer le canvas ComfyUI quand on fait défiler la liste ou les thèmes.
    root.addEventListener("wheel", (e) => e.stopPropagation(), { passive: true });

    const folderBar = document.createElement("div");
    folderBar.className = "ars-yp-bar";

    const subBar = document.createElement("div");
    subBar.className = "ars-yp-subbar";

    const themeBar = document.createElement("div");
    themeBar.className = "ars-yp-themebar";

    const listEl = document.createElement("div");
    listEl.className = "ars-yp-list";

    const footBar = document.createElement("div");
    footBar.className = "ars-yp-foot";

    root.append(folderBar, subBar, themeBar, listEl, footBar);

    const getSelectedTokens = () => parseTokensFromText(textWidget.value);

    const setPromptTokens = (tokens) => {
        const nextVal = buildChoiceExpression(tokens);
        textWidget.value = nextVal;
        if (textWidget.inputEl) textWidget.inputEl.value = nextVal;
        textWidget.callback?.(nextVal);
        node.setDirtyCanvas?.(true, true);
        render();
    };

    const preferredSub1ForItem = (item) => {
        const subs = item.sub_keys || [];
        if (!subs.length) return "";
        if (subs.length === 1) return subs[0];
        const local = state.perItemSubKey.get(item.root_key);
        if (local && subs.includes(local)) return local;
        if (state.activeSubKey && subs.includes(state.activeSubKey)) return state.activeSubKey;
        return subs.includes("best-medium") ? "best-medium" : subs[0];
    };

    const preferredTokenForItem = (item, themeOverride = null) => {
        const sub1 = preferredSub1ForItem(item);
        if (!sub1) return item.root_key;
        if (!item.has_nested) return `${item.root_key}/${sub1}`;
        const theme = themeOverride || "*";
        return `${item.root_key}/${sub1}/${theme}`;
    };

    const getVisibleItems = () => {
        if (state.activeFolder === "__ALL__") return state.data.items;
        return state.data.items.filter((it) => it.folder === state.activeFolder);
    };

    const syncSubKeysFromPrompt = () => {
        const tokens = getSelectedTokens();
        for (const tok of tokens) {
            const { root: rk, sub1 } = splitToken(tok);
            if (!sub1) continue;
            const item = state.data.items.find((it) => it.root_key.toLowerCase() === rk.toLowerCase());
            if (item && (item.sub_keys || []).includes(sub1)) {
                state.perItemSubKey.set(item.root_key, sub1);
                if (!state.activeSubKey && item.sub_keys.length > 1) {
                    state.activeSubKey = sub1;
                }
            }
        }
    };

    const findItemByToken = (tok) => {
        const rk = splitToken(tok).root.toLowerCase();
        return state.data.items.find((it) => it.root_key.toLowerCase() === rk) || null;
    };

    const toggleThemeChip = (theme, visibleNestedItems) => {
        const cur = getSelectedTokens();
        // Cible les YAML multi-niveaux déjà cochés dans la vue, sinon tous ceux visibles (ex. Sort/).
        let targets = visibleNestedItems.filter((it) => getTokensForItem(it, cur).length > 0);
        if (!targets.length) targets = visibleNestedItems;
        if (!targets.length) return;

        const targetRoots = new Set(targets.map((it) => it.root_key.toLowerCase()));
        const themeLow = theme.toLowerCase();

        if (theme === "*") {
            // Remplace les tokens des YAML cibles par /* (ou retire si déjà exactement /*).
            const alreadyAllStar = targets.every((it) => {
                const toks = getTokensForItem(it, cur);
                return toks.length === 1 && splitToken(toks[0]).sub2 === "*";
            });
            const kept = cur.filter((t) => !targetRoots.has(splitToken(t).root.toLowerCase()));
            if (alreadyAllStar) {
                setPromptTokens(kept);
            } else {
                const added = targets.map((it) => preferredTokenForItem(it, "*"));
                setPromptTokens([...kept, ...added]);
            }
            return;
        }

        // Vérifie si ce thème est déjà sélectionné pour tous les YAML cibles.
        const allHaveTheme = targets.every((it) =>
            getTokensForItem(it, cur).some((t) => splitToken(t).sub2.toLowerCase() === themeLow)
        );
        let next;
        if (allHaveTheme) {
            next = cur.filter((t) => {
                const p = splitToken(t);
                return !(targetRoots.has(p.root.toLowerCase()) && p.sub2.toLowerCase() === themeLow);
            });
        } else {
            // Retire les éventuels tokens /* des cibles pour passer aux thèmes précis choisis.
            next = cur.filter((t) => {
                const p = splitToken(t);
                return !(targetRoots.has(p.root.toLowerCase()) && p.sub2 === "*");
            });
            const nextLow = new Set(next.map((t) => t.toLowerCase()));
            for (const it of targets) {
                const sub1 = preferredSub1ForItem(it);
                const avail = getThemesForItem(it, sub1);
                if (!avail.length || !avail.some((a) => a.toLowerCase() === themeLow)) continue;
                const tok = `${it.root_key}/${sub1}/${theme}`;
                if (!nextLow.has(tok.toLowerCase())) {
                    next.push(tok);
                    nextLow.add(tok.toLowerCase());
                }
            }
        }
        setPromptTokens(next);
    };

    const render = () => {
        const selected = getSelectedTokens();
        const visible = getVisibleItems();
        const visibleNested = visible.filter((it) => it.has_nested);

        // Barre de filtres par sous-répertoire
        folderBar.innerHTML = "";
        const makeFolderBtn = (label, value) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "ars-yp-btn" + (state.activeFolder === value ? " active" : "");
            b.textContent = label;
            b.addEventListener("click", () => {
                state.activeFolder = value;
                render();
            });
            return b;
        };
        folderBar.appendChild(makeFolderBtn("Toutes", "__ALL__"));
        for (const folder of state.data.folders) {
            folderBar.appendChild(makeFolderBtn(folder, folder));
        }
        const refreshBtn = document.createElement("button");
        refreshBtn.type = "button";
        refreshBtn.className = "ars-yp-btn refresh";
        refreshBtn.title = "Rescanner les fichiers YAML";
        refreshBtn.textContent = state.loading ? "..." : "↻";
        refreshBtn.disabled = state.loading;
        refreshBtn.addEventListener("click", () => loadYamls());
        folderBar.appendChild(refreshBtn);

        // Barre rapide niveau 1 (ex. best-small / best-medium / ...)
        const sharedSubs = getSharedSubKeys(visible);
        if (sharedSubs.length > 1) {
            subBar.style.display = "flex";
            subBar.innerHTML = "";
            const lbl = document.createElement("span");
            lbl.className = "ars-yp-sublabel";
            lbl.textContent = "Taille :";
            subBar.appendChild(lbl);
            if (!state.activeSubKey || !sharedSubs.includes(state.activeSubKey)) {
                state.activeSubKey = sharedSubs.includes("best-medium") ? "best-medium" : sharedSubs[0];
            }
            for (const sk of sharedSubs) {
                const sb = document.createElement("button");
                sb.type = "button";
                sb.className = "ars-yp-btn" + (state.activeSubKey === sk ? " sub-active" : "");
                sb.textContent = sk;
                sb.addEventListener("click", () => {
                    state.activeSubKey = sk;
                    let changed = false;
                    const updated = getSelectedTokens().map((tok) => {
                        const p = splitToken(tok);
                        if (!p.sub1) return tok;
                        const item = findItemByToken(tok);
                        if (item && (item.sub_keys || []).includes(sk)) {
                            state.perItemSubKey.set(item.root_key, sk);
                            const nextTok = p.sub2
                                ? `${item.root_key}/${sk}/${p.sub2}`
                                : `${item.root_key}/${sk}`;
                            if (nextTok.toLowerCase() !== tok.toLowerCase()) changed = true;
                            return nextTok;
                        }
                        return tok;
                    });
                    if (changed) {
                        setPromptTokens(updated);
                    } else {
                        render();
                    }
                });
                subBar.appendChild(sb);
            }
        } else {
            subBar.style.display = "none";
        }

        // Barre niveau 2 (thèmes, ex. supergirl, spidergwen...) quand des YAML multi-niveaux sont visibles
        const sharedThemes = getSharedThemes(visible, state.activeSubKey);
        if (sharedThemes.length > 0 && (state.activeFolder !== "__ALL__" || visibleNested.some((it) => getTokensForItem(it, selected).length > 0))) {
            themeBar.style.display = "flex";
            themeBar.innerHTML = "";
            const tlbl = document.createElement("span");
            tlbl.className = "ars-yp-sublabel";
            tlbl.textContent = "Thème :";
            themeBar.appendChild(tlbl);

            const activeNested = visibleNested.filter((it) => getTokensForItem(it, selected).length > 0);
            const activeThemesLow = new Set();
            let hasStar = false;
            for (const it of activeNested) {
                for (const t of getTokensForItem(it, selected)) {
                    const s2 = splitToken(t).sub2;
                    if (s2 === "*") hasStar = true;
                    else if (s2) activeThemesLow.add(s2.toLowerCase());
                }
            }

            const starBtn = document.createElement("button");
            starBtn.type = "button";
            starBtn.className = "ars-yp-btn theme-chip" + (hasStar ? " theme-active" : "");
            starBtn.title = "Tirer aléatoirement parmi tous les thèmes de cette taille (/*)";
            starBtn.textContent = "* (tous)";
            starBtn.addEventListener("click", () => toggleThemeChip("*", visibleNested));
            themeBar.appendChild(starBtn);

            for (const th of sharedThemes) {
                const tb = document.createElement("button");
                tb.type = "button";
                tb.className = "ars-yp-btn theme-chip" + (activeThemesLow.has(th.toLowerCase()) ? " theme-active" : "");
                tb.textContent = th;
                tb.addEventListener("click", () => toggleThemeChip(th, visibleNested));
                themeBar.appendChild(tb);
            }
        } else {
            themeBar.style.display = "none";
        }

        // Liste des YAML
        listEl.innerHTML = "";
        if (state.loading && !state.data.items.length) {
            const empty = document.createElement("div");
            empty.className = "ars-yp-empty";
            empty.textContent = "Scan des fichiers YAML...";
            listEl.appendChild(empty);
        } else if (state.error) {
            const empty = document.createElement("div");
            empty.className = "ars-yp-empty";
            empty.textContent = state.error;
            listEl.appendChild(empty);
        } else if (!state.data.exists) {
            const empty = document.createElement("div");
            empty.className = "ars-yp-empty";
            empty.textContent = `Dossier introuvable : ${state.data.root}`;
            listEl.appendChild(empty);
        } else if (!visible.length) {
            const empty = document.createElement("div");
            empty.className = "ars-yp-empty";
            empty.textContent = "Aucun fichier YAML dans ce filtre.";
            listEl.appendChild(empty);
        } else {
            for (const item of visible) {
                const itemTokens = getTokensForItem(item, selected);
                const checked = itemTokens.length > 0;

                const row = document.createElement("div");
                row.className = "ars-yp-row" + (checked ? " checked" : "");

                const cb = document.createElement("input");
                cb.type = "checkbox";
                cb.checked = checked;

                const nameSpan = document.createElement("span");
                nameSpan.className = "ars-yp-name";
                const infoCount = item.has_nested
                    ? `${item.sub_keys.length} tailles × ${getThemesForItem(item, preferredSub1ForItem(item)).length} thèmes`
                    : item.tokens.join(", ");
                nameSpan.title = `${item.rel} (${infoCount})`;
                nameSpan.textContent = item.label;
                if (item.label.toLowerCase() !== item.root_key.toLowerCase()) {
                    const keySpan = document.createElement("span");
                    keySpan.className = "ars-yp-key";
                    keySpan.textContent = item.root_key;
                    nameSpan.appendChild(keySpan);
                }

                const toggleItem = () => {
                    const cur = getSelectedTokens();
                    const rkLow = item.root_key.toLowerCase();
                    if (getTokensForItem(item, cur).length > 0) {
                        setPromptTokens(cur.filter((t) => splitToken(t).root.toLowerCase() !== rkLow));
                    } else {
                        setPromptTokens([...cur, preferredTokenForItem(item)]);
                    }
                };

                cb.addEventListener("change", (e) => {
                    e.stopPropagation();
                    toggleItem();
                });
                row.addEventListener("click", (e) => {
                    if (e.target === cb || e.target.tagName === "SELECT" || e.target.tagName === "OPTION") return;
                    toggleItem();
                });

                row.append(cb, nameSpan);

                if (item.has_nested) {
                    const nb = document.createElement("span");
                    nb.className = "ars-yp-badge nested";
                    const themeCount = itemTokens.length;
                    nb.textContent = themeCount
                        ? (themeCount === 1 && splitToken(itemTokens[0]).sub2 === "*"
                            ? "* tous"
                            : `${themeCount} thème${themeCount > 1 ? "s" : ""}`)
                        : `${getThemesForItem(item, preferredSub1ForItem(item)).length} thèmes`;
                    row.appendChild(nb);
                }

                if ((item.sub_keys || []).length > 1) {
                    const sel = document.createElement("select");
                    sel.className = "ars-yp-select";
                    const curSk = checked
                        ? (splitToken(itemTokens[0]).sub1 || preferredSub1ForItem(item))
                        : preferredSub1ForItem(item);
                    for (const sk of item.sub_keys) {
                        const opt = document.createElement("option");
                        opt.value = sk;
                        opt.textContent = sk;
                        if (sk.toLowerCase() === curSk.toLowerCase()) opt.selected = true;
                        sel.appendChild(opt);
                    }
                    sel.addEventListener("change", (e) => {
                        e.stopPropagation();
                        const newSk = sel.value;
                        state.perItemSubKey.set(item.root_key, newSk);
                        const cur = getSelectedTokens();
                        const rkLow = item.root_key.toLowerCase();
                        if (cur.some((t) => splitToken(t).root.toLowerCase() === rkLow)) {
                            const updated = cur.map((t) => {
                                const p = splitToken(t);
                                if (p.root.toLowerCase() !== rkLow) return t;
                                return p.sub2
                                    ? `${item.root_key}/${newSk}/${p.sub2}`
                                    : `${item.root_key}/${newSk}`;
                            });
                            setPromptTokens(updated);
                        }
                    });
                    row.appendChild(sel);
                }

                if (state.activeFolder === "__ALL__") {
                    const badge = document.createElement("span");
                    badge.className = "ars-yp-badge";
                    badge.textContent = item.folder;
                    row.appendChild(badge);
                }

                listEl.appendChild(row);
            }
        }

        // Pied de panneau : compteur + Cocher <filtre> + Effacer
        footBar.innerHTML = "";
        const countSpan = document.createElement("span");
        countSpan.className = "ars-yp-count";
        countSpan.textContent = `${selected.length} sélectionné${selected.length > 1 ? "s" : ""}`;
        footBar.appendChild(countSpan);

        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = "ars-yp-btn";
        allBtn.textContent = state.activeFolder === "__ALL__" ? "Tout cocher" : `Cocher ${state.activeFolder}`;
        allBtn.disabled = !visible.length;
        allBtn.addEventListener("click", () => {
            const cur = getSelectedTokens();
            const presentRoots = new Set(cur.map((t) => splitToken(t).root.toLowerCase()));
            const next = [...cur];
            for (const item of visible) {
                if (!presentRoots.has(item.root_key.toLowerCase())) {
                    next.push(preferredTokenForItem(item));
                    presentRoots.add(item.root_key.toLowerCase());
                }
            }
            setPromptTokens(next);
        });
        footBar.appendChild(allBtn);

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "ars-yp-btn";
        clearBtn.textContent = "Effacer";
        clearBtn.disabled = !selected.length && !String(textWidget.value || "").trim();
        clearBtn.addEventListener("click", () => setPromptTokens([]));
        footBar.appendChild(clearBtn);
    };

    const loadYamls = async () => {
        state.loading = true;
        state.error = "";
        render();
        try {
            const resp = await api.fetchApi("/arrssenne/wildcard_yamls");
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            state.data = await resp.json();
            if (state.activeFolder !== "__ALL__" && !state.data.folders.includes(state.activeFolder)) {
                state.activeFolder = "__ALL__";
            }
            syncSubKeysFromPrompt();
        } catch (err) {
            state.error = `Scan YAML impossible (${err?.message || err})`;
        } finally {
            state.loading = false;
            render();
        }
    };

    // Synchronise les cases si l'utilisateur édite la boîte de texte à la main.
    const prevCallback = textWidget.callback;
    textWidget.callback = function () {
        const r = prevCallback?.apply(this, arguments);
        syncSubKeysFromPrompt();
        render();
        return r;
    };
    if (textWidget.inputEl && !textWidget.inputEl._arsHooked) {
        textWidget.inputEl._arsHooked = true;
        textWidget.inputEl.addEventListener("input", () => {
            syncSubKeysFromPrompt();
            render();
        });
    }

    node._arsYamlPickerSync = () => {
        syncSubKeysFromPrompt();
        render();
    };

    const widget = node.addDOMWidget("arrssenne_yaml_picker", "arrssenne_yaml_picker", root, {
        serialize: false,
        hideOnZoom: false,
    });
    widget.computeSize = (width) => [width, 320];

    if (node.size) {
        const minW = Math.max(node.size[0], 560);
        const minH = Math.max(node.size[1], 660);
        if (minW !== node.size[0] || minH !== node.size[1]) {
            node.setSize?.([minW, minH]);
        }
    }

    loadYamls();
}

app.registerExtension({
    name: "Arrssenne.WildcardSubfolderRandomize",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== TARGET) return;

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = onConfigure?.apply(this, arguments);
            setTimeout(() => {
                mountYamlPicker(this);
                this._arsYamlPickerSync?.();
            }, 0);
            return r;
        };
    },
    nodeCreated(node) {
        if (node.comfyClass !== TARGET) return;
        const w = node.widgets?.find((w) => w.name === "control_after_generate");
        if (w) w.value = "randomize";
        setTimeout(() => mountYamlPicker(node), 0);
    },
});
