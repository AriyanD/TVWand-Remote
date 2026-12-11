import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function patchFile(path, patches, label) {
  let source;
  try {
    source = readFileSync(path, 'utf8');
  } catch (error) {
    throw new Error(
      `Could not locate ${label}. The installed dependency layout may have changed.`,
      { cause: error },
    );
  }

  let changed = false;
  for (const { original, replacement, description } of patches) {
    if (source.includes(original)) {
      source = source.replace(original, replacement);
      changed = true;
      console.log(`Applied ${description}.`);
    } else if (source.includes(replacement)) {
      console.log(`${description} is already applied.`);
    } else {
      throw new Error(
        `Unexpected ${label} contents; refusing to apply an unsafe patch (${description}).`,
      );
    }
  }

  if (changed) writeFileSync(path, source);
}

const templatePath = resolve(
  projectRoot,
  'node_modules/@capacitor/cli/dist/util/template.js',
);

patchFile(
  templatePath,
  [
    {
      original: 'const tar_1 = tslib_1.__importDefault(require("tar"));',
      replacement: 'const tar_1 = require("tar");',
      description: 'Capacitor CLI tar import compatibility patch',
    },
    {
      original: 'await tar_1.default.extract(',
      replacement: 'await tar_1.extract(',
      description: 'Capacitor CLI tar.extract compatibility patch',
    },
  ],
  'Capacitor CLI template helper',
);

const tar = await import('tar');
if (typeof tar.extract !== 'function') {
  throw new Error('The installed tar package does not expose the expected extract() API.');
}

const messageHandlerPath = resolve(
  projectRoot,
  'node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/MessageHandler.java',
);

patchFile(
  messageHandlerPath,
  [
    {
      original: `                data.put("error", errorResult);
                Logger.debug("Sending plugin error: " + data.toString());`,
      replacement: `                // Do not expose native exception details or arbitrary plugin error data to the WebView.
                // Keep a stable error code for application-level handling.
                JSObject errorDetails = new JSObject(errorResult.toString());
                PluginResult safeError = new PluginResult();
                safeError.put("message", "Native plugin operation failed.");
                String errorCode = errorDetails.getString("code");
                if (errorCode != null && errorCode.matches("[A-Za-z0-9_.-]{1,64}")) {
                    safeError.put("code", errorCode);
                }
                data.put("error", safeError);
                Logger.debug("Sending sanitized plugin error response.");`,
      description: 'Capacitor native error response sanitization',
    },
    {
      original: 'final String runScript = "window.Capacitor.fromNative(" + data.toString() + ")";',
      replacement: 'final String runScript = "window.Capacitor.fromNative(JSON.parse(" + org.json.JSONObject.quote(data.toString()) + "))";',
      description: 'Capacitor legacy bridge JavaScript serialization hardening',
    },
  ],
  'Capacitor Android MessageHandler',
);
