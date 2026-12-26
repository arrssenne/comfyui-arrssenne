// comfyui-Arrssenne — "Lines from folder" : un nouveau nœud démarre avec
// control_after_generate = increment (au lieu de randomize, le défaut de ComfyUI),
// pour enchaîner les prompts 0, 1, 2... Un workflow sauvegardé garde son propre réglage.
import { app } from "../../scripts/app.js";

app.registerExtension({
    name: "Arrssenne.LinesFromFolderIncrement",
    nodeCreated(node) {
        if (node.comfyClass !== "ArrssenneLinesFromFolder") return;
        const w = node.widgets?.find((w) => w.name === "control_after_generate");
        if (w) w.value = "increment";
    },
});
