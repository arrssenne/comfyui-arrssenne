// comfyui-Arrssenne — "Wildcard prompt + subfolder" : un nouveau nœud démarre avec
// control_after_generate = randomize (pour tirer une wildcard différente à chaque run
// quand on lance plusieurs images à la file). Un workflow sauvegardé garde son réglage.
import { app } from "../../scripts/app.js";

app.registerExtension({
    name: "Arrssenne.WildcardSubfolderRandomize",
    nodeCreated(node) {
        if (node.comfyClass !== "ArrssenneWildcardWithSubfolder") return;
        const w = node.widgets?.find((w) => w.name === "control_after_generate");
        if (w) w.value = "randomize";
    },
});
