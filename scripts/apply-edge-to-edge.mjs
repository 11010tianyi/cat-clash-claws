// Runs after `cap sync`. Lets the WebView draw under the status bar,
// navigation bar, and cutout so CSS safe-area insets match the phone.
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const androidDir = path.join(root, "android");

if (!existsSync(androidDir)) {
  console.log("[apply-edge-to-edge] android/ not generated yet, skipping.");
  process.exit(0);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(androidDir);

for (const file of files) {
  if (!file.endsWith("styles.xml") && !file.endsWith("themes.xml")) continue;
  let xml = readFileSync(file, "utf8");
  if (!xml.includes("AppTheme")) continue;
  const items = [
    ["android:statusBarColor", "@android:color/transparent"],
    ["android:navigationBarColor", "@android:color/transparent"],
    ["android:windowLayoutInDisplayCutoutMode", "shortEdges"],
    ["android:enforceStatusBarContrast", "false"],
    ["android:enforceNavigationBarContrast", "false"],
  ];
  let changed = false;
  for (const [name, value] of items) {
    if (xml.includes(name)) continue;
    xml = xml.replace(
      /(<style[^>]*name="AppTheme[^"]*"[^>]*>)/,
      `$1\n        <item name="${name}">${value}</item>`
    );
    changed = true;
  }
  if (changed) {
    writeFileSync(file, xml);
    console.log(`[apply-edge-to-edge] Updated ${path.relative(root, file)}`);
  }
}

const javaActivity = files.find((file) => file.endsWith("MainActivity.java"));
const kotlinActivity = files.find((file) => file.endsWith("MainActivity.kt"));

if (kotlinActivity) {
  let src = readFileSync(kotlinActivity, "utf8");
  if (!src.includes("setDecorFitsSystemWindows")) {
    if (!src.includes("import android.os.Bundle")) {
      src = src.replace("package ", "package ");
      src = src.replace(/^(package .+\n)/, "$1\nimport android.os.Bundle\nimport androidx.core.view.WindowCompat\n");
    } else if (!src.includes("import androidx.core.view.WindowCompat")) {
      src = src.replace(/^(package .+\n)/, "$1import androidx.core.view.WindowCompat\n");
    }
    if (src.includes("override fun onCreate")) {
      src = src.replace(
        /super\.onCreate\(([^)]*)\)/,
        "super.onCreate($1)\n        WindowCompat.setDecorFitsSystemWindows(window, false)"
      );
    } else {
      src = src.replace(
        /class MainActivity[^{]*\{/,
        `class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: Bundle?) {\n        super.onCreate(savedInstanceState)\n        WindowCompat.setDecorFitsSystemWindows(window, false)\n    }`
      );
    }
    writeFileSync(kotlinActivity, src);
    console.log(`[apply-edge-to-edge] Updated ${path.relative(root, kotlinActivity)}`);
  }
} else if (javaActivity) {
  let src = readFileSync(javaActivity, "utf8");
  if (!src.includes("setDecorFitsSystemWindows")) {
    if (!src.includes("import android.os.Bundle;")) {
      src = src.replace(/^(package .+;\n)/, "$1\nimport android.os.Bundle;\nimport androidx.core.view.WindowCompat;\n");
    } else if (!src.includes("import androidx.core.view.WindowCompat;")) {
      src = src.replace(/^(package .+;\n)/, "$1import androidx.core.view.WindowCompat;\n");
    }
    if (src.includes("void onCreate")) {
      src = src.replace(
        /super\.onCreate\(([^)]*)\);/,
        "super.onCreate($1);\n        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);"
      );
    } else {
      src = src.replace(
        /class MainActivity[^{]*\{/,
        `class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);\n    }`
      );
    }
    writeFileSync(javaActivity, src);
    console.log(`[apply-edge-to-edge] Updated ${path.relative(root, javaActivity)}`);
  }
} else {
  console.log("[apply-edge-to-edge] MainActivity not found, theme-only.");
}
