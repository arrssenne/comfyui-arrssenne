// comfyui-Arrssenne — compact view for Ziggart "GGUF Vision Prompt Review & Chat".
// Hides every settings widget of the node and keeps only the chat panel
// (vision_chat_panel), so the node can be used as a big chat window.
// Values of hidden widgets are still saved and used. Right-click the node ->
// "Afficher les réglages (Arrssenne)" to show them again.
import { app } from "../../scripts/app.js";

const TARGET = "ZiggartGGUFVisionPromptChatGate";
const KEEP = "vision_chat_panel";
const PROP = "arrssenne_hide_settings";

function applyCompact(node) {
    const hide = node.properties?.[PROP] !== false;
    for (const w of node.widgets || []) {
        if (w.name === KEEP) continue;
        if (!w._arrssenneOrig) w._arrssenneOrig = { computeSize: w.computeSize };
        w.hidden = hide;
        w.computeSize = hide ? () => [0, -4] : w._arrssenneOrig.computeSize;
    }
    node.setDirtyCanvas?.(true, true);
}

app.registerExtension({
    name: "Arrssenne.CompactVisionChat",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== TARGET) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);
            this.properties = this.properties || {};
            if (this.properties[PROP] === undefined) this.properties[PROP] = true;
            setTimeout(() => applyCompact(this), 0);
            return r;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = onConfigure?.apply(this, arguments);
            setTimeout(() => applyCompact(this), 0);
            return r;
        };

        const getExtraMenuOptions = nodeType.prototype.getExtraMenuOptions;
        nodeType.prototype.getExtraMenuOptions = function (_, options) {
            const r = getExtraMenuOptions?.apply(this, arguments);
            const hidden = this.properties?.[PROP] !== false;
            options.unshift({
                content: hidden ? "Afficher les réglages (Arrssenne)" : "Masquer les réglages (Arrssenne)",
                callback: () => {
                    this.properties[PROP] = !hidden;
                    applyCompact(this);
                },
            });
            return r;
        };
    },
});
