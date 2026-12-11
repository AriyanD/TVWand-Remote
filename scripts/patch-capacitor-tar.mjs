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
    // Check the replacement first: some replacements contain their own anchor text,
    // so checking the original first would re-apply them on every run.
    if (source.includes(replacement)) {
      console.log(`${description} is already applied.`);
    } else if (source.includes(original)) {
      source = source.replace(original, () => replacement);
      changed = true;
      console.log(`Applied ${description}.`);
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
      replacement: `                // Never expose native exception details or arbitrary plugin error data to the WebView.
                PluginResult safeError = new PluginResult();
                safeError.put("message", "Native plugin operation failed.");
                data.put("error", safeError);
                Logger.debug("Sending sanitized plugin error response.");`,
      description: 'Capacitor native error response sanitization',
    },
    {
      original: 'final String runScript = "window.Capacitor.fromNative(" + data.toString() + ")";',
      replacement: 'final String runScript = "window.Capacitor.fromNative(JSON.parse(" + org.json.JSONObject.quote(data.toString()) + "))";',
      description: 'Capacitor legacy bridge JavaScript serialization hardening',
    },
    {
      original: '            String callbackId = postData.getString("callbackId");',
      replacement: `            String callbackId = postData.getString("callbackId");

            // Capacitor 6.2.4 generates decimal numeric callback IDs; "-1" means no callback.
            // Normalize only Capacitor messages. Cordova callback IDs use a separate contract.
            if (!isCordovaPlugin && !isJavaScriptError) {
                if (callbackId == null || !callbackId.matches("-1|[0-9]+")) {
                    throw new IllegalArgumentException("Invalid Capacitor callback ID");
                }
                try {
                    callbackId = Long.toString(Long.parseLong(callbackId));
                } catch (NumberFormatException exception) {
                    throw new IllegalArgumentException("Invalid Capacitor callback ID", exception);
                }
            }`,
      description: 'Capacitor callback ID numeric validation and normalization',
    },
    {
      original: `                String pluginId = postData.getString("pluginId");
                String methodName = postData.getString("methodName");`,
      replacement: `                // These values are echoed back to the WebView in the response message, so only
                // accept plain identifiers (plugin names and Java method names).
                String pluginId = requireSafeIdentifier(postData.getString("pluginId"), "plugin ID");
                String methodName = requireSafeIdentifier(postData.getString("methodName"), "method name");`,
      description: 'Capacitor plugin ID and method name validation',
    },
    {
      original: '    private void legacySendResponseMessage(PluginResult data) {',
      replacement: `    private static String requireSafeIdentifier(String value, String fieldName) {
        if (value == null || value.isEmpty() || value.length() > 128) {
            throw new IllegalArgumentException("Invalid Capacitor " + fieldName);
        }
        // Rebuild the value character by character from an explicit allowlist so that
        // nothing outside [A-Za-z0-9_$.-] can ever reach the WebView.
        StringBuilder safe = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            boolean allowed =
                (c >= 'a' && c <= 'z') ||
                (c >= 'A' && c <= 'Z') ||
                (c >= '0' && c <= '9') ||
                c == '_' ||
                c == '$' ||
                c == '.' ||
                c == '-';
            if (!allowed) {
                throw new IllegalArgumentException("Invalid Capacitor " + fieldName);
            }
            safe.append(c);
        }
        return safe.toString();
    }

    private void legacySendResponseMessage(PluginResult data) {`,
      description: 'Capacitor identifier allowlist helper',
    },
  ],
  'Capacitor Android MessageHandler',
);
