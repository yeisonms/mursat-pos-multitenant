// print-proxy/index.js
const express = require('express');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const app = express();
const PORT = 8081;
const IS_WINDOWS = process.platform === 'win32';
const WORKER_SCRIPT = path.join(__dirname, 'windows-raw-printer.ps1');

/**
 * CORS + Chrome Private Network Access fix.
 * Chrome (v94+) sends a preflight with 'Access-Control-Request-Private-Network: true'
 * for any HTTPS→localhost request. We must respond with the matching Allow header.
 */
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Printer-IP, X-Printer-Port, X-Printer-Type, X-Printer-Name, X-Printer-Name-Encoded'
  );
  // Critical header Chrome requires for Private Network Access
  res.setHeader('Access-Control-Allow-Private-Network', 'true');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Parse raw binary body
app.use(express.raw({ type: '*/*', limit: '10mb' }));

// Per-printer FIFO queue to prevent concurrent writes to the same device
const printQueues = {};

function enqueueForTarget(queueKey, taskFn) {
  if (!printQueues[queueKey]) {
    printQueues[queueKey] = Promise.resolve();
  }
  const next = printQueues[queueKey].then(taskFn);
  printQueues[queueKey] = next.catch((err) => {
    console.error(`[QUEUE ERROR] for ${queueKey}:`, err.message || err);
  });
  return next;
}

// =========================================================================
// Persistent PowerShell RAW Spooler Worker (Windows USB / BT printers)
// =========================================================================
let psWorker = null;
let psStdoutBuffer = '';
let psRequestCounter = 0;
const psPending = new Map();

function rejectAllPendingWorkerRequests(reason) {
  for (const [id, pending] of psPending.entries()) {
    clearTimeout(pending.timer);
    pending.reject(new Error(reason));
    psPending.delete(id);
  }
}

function ensureWindowsWorker() {
  if (!IS_WINDOWS) {
    throw new Error('La impresión directa USB Windows solo está disponible en equipos Windows.');
  }
  if (psWorker && !psWorker.killed && psWorker.stdin && !psWorker.stdin.destroyed) {
    return psWorker;
  }

  psStdoutBuffer = '';
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', WORKER_SCRIPT],
    {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    }
  );

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    psStdoutBuffer += chunk;
    let newlineIndex = psStdoutBuffer.indexOf('\n');
    while (newlineIndex !== -1) {
      const line = psStdoutBuffer.slice(0, newlineIndex).trim();
      psStdoutBuffer = psStdoutBuffer.slice(newlineIndex + 1);
      newlineIndex = psStdoutBuffer.indexOf('\n');

      if (!line.startsWith('__JSON__')) continue;
      const jsonText = line.slice('__JSON__'.length);
      try {
        const msg = JSON.parse(jsonText);
        const pending = psPending.get(msg.id);
        if (pending) {
          clearTimeout(pending.timer);
          psPending.delete(msg.id);
          if (msg.ok) {
            pending.resolve(msg);
          } else {
            pending.reject(new Error(msg.error || 'Error en worker de impresión Windows'));
          }
        }
      } catch (parseErr) {
        console.error('[WORKER PARSE ERROR]', parseErr.message, line);
      }
    }
  });

  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (errChunk) => {
    const trimmed = errChunk.trim();
    if (trimmed) {
      console.error('[WORKER STDERR]', trimmed);
    }
  });

  child.on('error', (err) => {
    console.error('[WORKER ERROR]', err.message);
    if (psWorker === child) psWorker = null;
    rejectAllPendingWorkerRequests(`Worker Windows falló: ${err.message}`);
  });

  child.on('exit', (code, signal) => {
    if (psWorker === child) psWorker = null;
    if (psPending.size > 0) {
      rejectAllPendingWorkerRequests(
        `Worker Windows se cerró inesperadamente (code=${code}, signal=${signal}).`
      );
    }
  });

  psWorker = child;
  return child;
}

function sendWorkerCommand(command, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = ensureWindowsWorker();
    } catch (err) {
      return reject(err);
    }

    const id = `req_${++psRequestCounter}`;
    const timer = setTimeout(() => {
      psPending.delete(id);
      reject(new Error('Tiempo de espera agotado comunicándose con el spooler de Windows.'));
    }, timeoutMs);

    psPending.set(id, { resolve, reject, timer });

    try {
      worker.stdin.write(`${JSON.stringify({ ...command, id })}\n`, 'utf8');
    } catch (writeErr) {
      clearTimeout(timer);
      psPending.delete(id);
      reject(writeErr);
    }
  });
}

// =========================================================================
// Endpoints
// =========================================================================
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    version: '2.0.0',
    supportsWindowsRaw: IS_WINDOWS,
  });
});

app.get('/printers', async (_req, res) => {
  if (!IS_WINDOWS) {
    return res.json({ printers: [], supportsWindowsRaw: false });
  }
  try {
    const result = await sendWorkerCommand({ action: 'list' }, 12000);
    const rawList = result.printers;
    const list = Array.isArray(rawList) ? rawList : rawList ? [rawList] : [];
    const normalized = list
      .filter((p) => p && p.name)
      .map((p) => ({
        name: String(p.name),
        portName: String(p.portName || ''),
        isDefault: Boolean(p.isDefault),
        workOffline: Boolean(p.workOffline),
      }));
    return res.json({ printers: normalized, supportsWindowsRaw: true });
  } catch (err) {
    console.error('[ERROR] /printers failed:', err.message);
    return res.status(500).json({ error: err.message, printers: [] });
  }
});

app.post('/print', async (req, res) => {
  const payload = req.body;
  if (!Buffer.isBuffer(payload) || payload.length === 0) {
    return res.status(400).send('Empty or invalid payload');
  }

  const printerType = (req.header('X-Printer-Type') || '').toLowerCase().trim();
  const printerIp = (req.header('X-Printer-IP') || '').trim();
  const rawPrinterName = (req.header('X-Printer-Name') || '').trim();
  const isNameEncoded = req.header('X-Printer-Name-Encoded') === '1';

  let printerName = rawPrinterName;
  if (rawPrinterName && isNameEncoded) {
    try {
      printerName = decodeURIComponent(rawPrinterName);
    } catch {
      printerName = rawPrinterName;
    }
  }

  // ---- Mode 1: Direct Windows RAW Spooler (USB / Bluetooth) ----
  if (printerType === 'windows' || (printerName && !printerIp)) {
    if (!printerName) {
      return res.status(400).send('Missing X-Printer-Name header');
    }

    console.log(`[PRINT:WIN] Received job of ${payload.length} bytes for "${printerName}"`);

    enqueueForTarget(`windows:${printerName}`, async () => {
      try {
        const result = await sendWorkerCommand(
          {
            action: 'print',
            printerName,
            docName: 'Muvendi POS',
            dataBase64: payload.toString('base64'),
          },
          10000
        );
        console.log(
          `[SUCCESS:WIN] Sent ${result.bytesWritten || payload.length} bytes to "${printerName}"`
        );
        if (!res.headersSent) {
          res.status(200).send('Print job sent successfully');
        }
      } catch (err) {
        console.error(`[ERROR:WIN] Failed printing to "${printerName}":`, err.message);
        if (!res.headersSent) {
          res.status(500).send(`Failed to print to Windows printer: ${err.message}`);
        }
      }
      // Small delay so the thermal printer finishes clearing its buffer
      await new Promise((r) => setTimeout(r, 350));
    });
    return;
  }

  // ---- Mode 2: Network TCP/IP Printer (LAN / Wi-Fi, port 9100) ----
  const printerPort = Number(req.header('X-Printer-Port')) || 9100;
  if (!printerIp) return res.status(400).send('Missing X-Printer-IP header');

  console.log(`[PRINT:TCP] Received job of ${payload.length} bytes for ${printerIp}:${printerPort}`);

  enqueueForTarget(`tcp:${printerIp}:${printerPort}`, () => {
    return new Promise((resolve) => {
      const client = new net.Socket();
      client.setTimeout(5000);

      let finished = false;
      const finish = (_err, statusCode, msg) => {
        if (finished) return;
        finished = true;
        if (!res.headersSent) res.status(statusCode).send(msg);
        if (!client.destroyed) client.destroy();
        // Add a small 1-second delay before resolving to let the printer clear its internal buffer
        setTimeout(resolve, 1000);
      };

      client.on('error', (err) => {
        console.error(`[ERROR:TCP] Connection to ${printerIp}:${printerPort} failed:`, err.message);
        finish(err, 500, `Failed to connect to printer: ${err.message}`);
      });

      client.on('timeout', () => {
        console.error(`[ERROR:TCP] Connection to ${printerIp}:${printerPort} timed out.`);
        finish(new Error('Timeout'), 504, 'Printer connection timed out');
      });

      client.connect(printerPort, printerIp, () => {
        console.log(`[CONNECTED] Sending data to ${printerIp}:${printerPort}...`);
        client.write(payload, () => {
          console.log(`[SUCCESS:TCP] Data sent successfully to ${printerIp}:${printerPort}`);
          client.end();

          let closed = false;
          client.once('close', () => {
            closed = true;
            finish(null, 200, 'Print job sent successfully');
          });

          setTimeout(() => {
            if (!closed) {
              console.log(`[FORCE CLOSE] Printer did not close in time`);
              finish(null, 200, 'Print job sent successfully (forced)');
            }
          }, 3000);
        });
      });
    });
  });
});

process.on('SIGINT', () => {
  if (psWorker && !psWorker.killed) {
    try {
      psWorker.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
});

app.listen(PORT, () => {
  console.log('=================================');
  console.log('Muvendi Local Print Proxy v2.0');
  console.log(`Listening on http://localhost:${PORT}`);
  console.log(`Modes: TCP/IP (LAN) + Windows RAW USB/BT (${IS_WINDOWS ? 'ACTIVE' : 'OFF'})`);
  console.log('=================================');
  console.log('Keep this window open to enable silent TCP & USB printing.');

  // Pre-calentar worker PowerShell para que la primera consulta /printers o impresión USB sea instantánea
  if (IS_WINDOWS) {
    setTimeout(() => {
      try {
        ensureWindowsWorker();
      } catch (err) {
        console.error('[WORKER PREWARM ERROR]', err.message);
      }
    }, 250);
  }
});
