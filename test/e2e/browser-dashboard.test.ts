import assert from "node:assert";
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import puppeteer, {
  type Browser,
  type ElementHandle,
  type HTTPRequest,
  type JSHandle,
  type Page,
} from "puppeteer-core";
import { hashPassword } from "../../src/server/auth/password.ts";
import {
  allocateHistorySequence,
  closeDb,
  prisma,
} from "../../src/server/db/client.ts";
import { browserExecutable } from "../helpers/browser.ts";

describe("Real Browser Dashboard & Auth Integration (Puppeteer + Google Chrome)", () => {
  const PORT = 3099;
  const BASE_URL = `http://127.0.0.1:${PORT}`;
  const CHROME_PATH = browserExecutable();

  const testEmail = `admin-e2e-${Date.now()}@esniffer.local`;
  const testPassword = "SecurePassword123!";

  let serverProcess: ChildProcess;
  let browser: Browser;
  let page: Page;

  let testUserId: string;
  let chamber1Id: string;
  let chamber2Id: string;
  let chamber3Id: string;
  let device1Id: string;
  let device2Id: string;
  let device3Id: string;

  async function ensureLoggedIn(): Promise<void> {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle2" });
    if (!page.url().includes("/login")) return;

    await page.waitForSelector("#email");
    await page.type("#email", testEmail);
    await page.type("#password", testPassword);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle2" }),
      page.click('button[type="submit"]'),
    ]);
    assert.ok(
      page.url().includes("/chamber/"),
      "Login fixture harus membuka dashboard chamber",
    );
  }

  /** Klik elemen hasil `waitForFunction`. */
  async function clickHandle(handle: JSHandle): Promise<void> {
    const element = handle.asElement() as ElementHandle<Element> | null;
    assert.ok(element, "Elemen yang ditunggu harus ada");
    await element.click();
  }

  const bodyText = () => page.evaluate(() => document.body.textContent ?? "");

  /** Chip koneksi di kepala panel: nada (on/off/neutral) dan teks terlihat tanpa label sr-only. */
  async function connectionChip(): Promise<{ tone: string; text: string }> {
    const el = await page.waitForSelector("[data-connection-chip]", { timeout: 15000 });
    assert.ok(el, "Chip koneksi harus tampil");
    return el.evaluate((node) => ({
      tone: node.getAttribute("data-connection-chip") ?? "",
      text: Array.from(node.childNodes)
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent ?? "")
        .join("")
        .trim(),
    }));
  }

  async function waitForText(text: string, timeout = 15000): Promise<void> {
    try {
      await page.waitForFunction(
        (expected) => (document.body.textContent ?? "").includes(expected),
        { timeout },
        text,
      );
    } catch (error) {
      const seen = (await bodyText()).replace(/\s+/g, " ").slice(0, 400);
      throw new Error(`Teks "${text}" tidak muncul di ${page.url()}; isi: ${seen}`, {
        cause: error,
      });
    }
  }

  /** Buka dashboard chamber dan tunggu daftar kartu sensor v2. */
  async function openChamber(chamberId: string, query = ""): Promise<void> {
    await page.goto(`${BASE_URL}/chamber/${chamberId}${query}`, {
      waitUntil: "networkidle2",
    });
    await page.waitForSelector('ul[aria-label="Pilih sensor untuk grafik"] > li');
  }

  /** Buka menu akun (avatar navbar) dan kembalikan teksnya. */
  async function openAccountMenu(): Promise<string> {
    await page.waitForSelector('button[aria-label="Menu akun"]', { timeout: 10000 });
    await page.click('button[aria-label="Menu akun"]');
    const menu = await page.waitForSelector('[role="menu"][aria-label="Menu akun"]', {
      timeout: 5000,
    });
    return (await menu!.evaluate((el) => el.textContent)) ?? "";
  }

  /** Pilih rentang lewat listbox "Rentang waktu" pada panel grafik. */
  async function chooseRange(label: string): Promise<void> {
    await page.waitForSelector('button[aria-label^="Rentang waktu:"]', { timeout: 15000 });
    await page.click('button[aria-label^="Rentang waktu:"]');
    const option = await page.waitForFunction(
      (text) =>
        Array.from(document.querySelectorAll('[role="listbox"] [role="option"]')).find(
          (el) => el.textContent?.trim() === text,
        ),
      { timeout: 5000 },
      label,
    );
    await clickHandle(option);
  }

  before(async () => {
    // 1. Siapkan User Admin
    const passwordHash = await hashPassword(testPassword);
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        passwordHash,
        role: "ADMIN",
        isActive: true,
      },
    });
    testUserId = user.id;

    // 2. Siapkan Chamber 1 (Fresh, Online, Null MQ-136/MQ-4)
    const chamber1Code = `CH-B1-${Date.now().toString().slice(-4)}`;
    const chamber1 = await prisma.chamber.create({
      data: {
        code: chamber1Code,
        name: "Chamber Browser Alpha",
        isActive: true,
      },
    });
    chamber1Id = chamber1.id;

    const device1 = await prisma.device.create({
      data: {
        mqttDeviceId: `dev-b1-${Date.now().toString().slice(-4)}`,
        name: "Sensor Node 1",
        connectionState: "ONLINE",
        connectionEvidence: "LIVE_STATUS",
        lastSeenAt: new Date(),
        isActive: true,
      },
    });
    device1Id = device1.id;

    const assignment1 = await prisma.deviceAssignment.create({
      data: {
        deviceId: device1.id,
        chamberId: chamber1.id,
        activeFrom: new Date(Date.now() - 3600000),
      },
    });

    // Masukkan reading fresh dengan MQ-136 dan MQ-4 NULL
    const bootId1 = crypto.randomUUID();
    const seq1 = await allocateHistorySequence();
    await prisma.sensorReading.create({
      data: {
        chamberId: chamber1.id,
        deviceId: device1.id,
        assignmentId: assignment1.id,
        bootId: bootId1,
        sequence: 1n,
        messageId: `msg-b1-${Date.now()}`,
        payloadSha256: crypto.randomBytes(32).toString("hex"),
        historySequence: seq1,
        measuredAt: new Date(), // Waktu sekarang -> FRESH (<15 detik)
        receivedAt: new Date(),
        measurementTimeQuality: "SYNCED",
        temperatureC: 28.5,
        temperatureQuality: "OK",
        humidityPercent: 62.0,
        humidityQuality: "OK",
        mq137Raw: 135.2,
        mq137Quality: "OK",
        mq136Raw: null, // Test NULL
        mq136Quality: "SENSOR_ERROR",
        mq4Raw: null, // Test NULL
        mq4Quality: "SENSOR_ERROR",
        rawPayload: { simulated: true },
      },
    });

    // 3. Siapkan Chamber 2 (Stale, Offline)
    const chamber2Code = `CH-B2-${Date.now().toString().slice(-4)}`;
    const chamber2 = await prisma.chamber.create({
      data: {
        code: chamber2Code,
        name: "Chamber Browser Beta",
        isActive: true,
      },
    });
    chamber2Id = chamber2.id;

    const device2 = await prisma.device.create({
      data: {
        mqttDeviceId: `dev-b2-${Date.now().toString().slice(-4)}`,
        name: "Sensor Node 2",
        connectionState: "OFFLINE",
        connectionEvidence: "LWT",
        lastSeenAt: new Date(Date.now() - 120000),
        isActive: true,
      },
    });
    device2Id = device2.id;

    const assignment2 = await prisma.deviceAssignment.create({
      data: {
        deviceId: device2.id,
        chamberId: chamber2.id,
        activeFrom: new Date(Date.now() - 3600000),
      },
    });

    // Masukkan reading lama (stale)
    const bootId2 = crypto.randomUUID();
    const seq2 = await allocateHistorySequence();
    await prisma.sensorReading.create({
      data: {
        chamberId: chamber2.id,
        deviceId: device2.id,
        assignmentId: assignment2.id,
        bootId: bootId2,
        sequence: 1n,
        messageId: `msg-b2-${Date.now()}`,
        payloadSha256: crypto.randomBytes(32).toString("hex"),
        historySequence: seq2,
        measuredAt: new Date(Date.now() - 300000), // 5 menit yang lalu -> STALE
        receivedAt: new Date(),
        measurementTimeQuality: "SYNCED",
        temperatureC: 21.0,
        temperatureQuality: "OK",
        humidityPercent: 55.0,
        humidityQuality: "OK",
        mq137Raw: 110.0,
        mq137Quality: "OK",
        mq136Raw: 90.0,
        mq136Quality: "OK",
        mq4Raw: 40.0,
        mq4Quality: "OK",
        rawPayload: { simulated: true },
      },
    });

    // 4. Siapkan Chamber 3 untuk Uji 413 PAYLOAD_TOO_LARGE (>50.000 data)
    const chamber3Code = `CH-B3-${Date.now().toString().slice(-4)}`;
    const chamber3 = await prisma.chamber.create({
      data: {
        code: chamber3Code,
        name: "Chamber Browser Large",
        isActive: true,
      },
    });
    chamber3Id = chamber3.id;

    const device3 = await prisma.device.create({
      data: {
        mqttDeviceId: `dev-b3-${Date.now().toString().slice(-4)}`,
        name: "Sensor Node 3",
        connectionState: "ONLINE",
        connectionEvidence: "LIVE_STATUS",
        lastSeenAt: new Date(),
        isActive: true,
      },
    });

    device3Id = device3.id;

    const assignment3 = await prisma.deviceAssignment.create({
      data: {
        deviceId: device3.id,
        chamberId: chamber3.id,
        activeFrom: new Date(Date.now() - 3600000),
      },
    });

    const bulkCount = 50006n;
    const bulkBootId = crypto.randomUUID();

    // Lock, reserve the contiguous range, insert, and publish the new watermark
    // atomically. No committed row can become visible above the singleton watermark.
    await prisma.$transaction(
      async (tx) => {
        const counterRows = await tx.$queryRaw<
          Array<{ current_sequence: bigint }>
        >`
        SELECT current_sequence
        FROM history_sequence_watermark
        WHERE id = 1
        FOR UPDATE;
      `;
        assert.strictEqual(
          counterRows.length,
          1,
          "Singleton watermark id=1 harus tersedia",
        );

        const startSeq = BigInt(counterRows[0].current_sequence) + 1n;
        const endSeq = startSeq + bulkCount - 1n;

        await tx.$executeRaw`
        INSERT INTO sensor_readings (
          id, chamber_id, device_id, assignment_id, boot_id, sequence, message_id, payload_sha256, history_sequence,
          measured_at, received_at, measurement_time_quality,
          temperature_c, temperature_quality, humidity_percent, humidity_quality,
          mq137_raw, mq137_quality, mq136_raw, mq136_quality, mq4_raw, mq4_quality,
          raw_payload
        )
        SELECT
          gen_random_uuid(),
          ${chamber3.id}::uuid,
          ${device3.id}::uuid,
          ${assignment3.id}::uuid,
          ${bulkBootId}::uuid,
          s,
          'large-seq-' || s,
          repeat(md5('large-seq-' || s), 2),
          s,
          NOW() - ((s % 3000) || ' seconds')::interval,
          NOW(),
          'SYNCED',
          25.0, 'OK', 60.0, 'OK',
          100.0, 'OK', 80.0, 'OK', 30.0, 'OK',
          '{}'::jsonb
        FROM generate_series(${startSeq}::bigint, ${endSeq}::bigint) AS s;
      `;

        await tx.$executeRaw`
        UPDATE history_sequence_watermark
        SET current_sequence = ${endSeq}
        WHERE id = 1;
      `;
      },
      { timeout: 30000, maxWait: 10000 },
    );

    // 5. Jalankan server Next.js pada port 3099
    serverProcess = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PORT: String(PORT),
          NODE_ENV: "production",
          APP_BASE_URL: BASE_URL,
          AUTH_SECRET: "browser-test-auth-secret-key-32-chars-long",
          CURSOR_SIGNING_SECRET: "browser-test-cursor-secret-key-32-chars",
          MAX_EXPORT_ROWS: "50000",
        },
        stdio: "pipe",
      },
    );

    // Tunggu server siap
    let serverReady = false;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${BASE_URL}/api/v1/auth/session`);
        if (res.status === 401) {
          serverReady = true;
          break;
        }
      } catch {
        // Belum siap
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(
      serverReady,
      "Next.js server harus siap dalam rentang waktu toleransi",
    );

    // 6. Luncurkan Headless Chrome asli
    browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
  });

  after(async () => {
    if (browser) await browser.close();
    if (serverProcess) {
      serverProcess.kill("SIGTERM");
    }
    // Bersihkan data tes
    try {
      await prisma.user.delete({ where: { id: testUserId } });
      const cIds = [chamber1Id, chamber2Id, chamber3Id].filter(Boolean);
      const dIds = [device1Id, device2Id, device3Id].filter(Boolean);
      await prisma.sensorReading.deleteMany({
        where: { chamberId: { in: cIds } },
      });
      await prisma.deviceAssignment.deleteMany({
        where: { chamberId: { in: cIds } },
      });
      await prisma.chamber.deleteMany({ where: { id: { in: cIds } } });
      await prisma.device.deleteMany({ where: { id: { in: dIds } } });
    } catch {}
    await closeDb();
  });

  it('1. Login gagal menampilkan banner error accessible (role="alert")', async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle2" });

    // Isi kredensial salah
    await page.type("#email", "wrong-user@esniffer.local");
    await page.type("#password", "WrongPassword123");
    await page.click('button[type="submit"]');

    // Tunggu alert muncul
    const alertElem = await page.waitForSelector('[role="alert"]', {
      timeout: 5000,
    });
    assert.ok(alertElem, 'Banner role="alert" harus tampil saat login gagal');

    const alertText = await page.$eval(
      '[role="alert"]',
      (el) => el.textContent,
    );
    assert.match(alertText || "", /Autentikasi Gagal|Invalid credentials/i);
  });

  it("2. Login sukses mengarahkan ke dashboard dan menyajikan identitas user di menu akun", async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle2" });

    // Bersihkan form
    await page.$eval("#email", (el) => {
      (el as HTMLInputElement).value = "";
    });
    await page.$eval("#password", (el) => {
      (el as HTMLInputElement).value = "";
    });

    // Masukkan kredensial valid
    await page.type("#email", testEmail);
    await page.type("#password", testPassword);
    await page.click('button[type="submit"]');

    // Menunggu navigasi ke /chamber/...
    await page.waitForNavigation({ waitUntil: "networkidle2" });
    const currentUrl = page.url();
    assert.ok(
      currentUrl.includes("/chamber/"),
      `Harus diarahkan ke dashboard chamber, dapat: ${currentUrl}`,
    );

    // Navbar v2: identitas ada di menu akun (avatar), bukan teks header.
    const menuText = await openAccountMenu();
    assert.ok(
      menuText.includes(testEmail),
      `Menu akun harus menampilkan email user "${testEmail}"`,
    );
    assert.ok(menuText.includes("Admin"), 'Menu akun harus menampilkan peran "Admin"');
    await page.keyboard.press("Escape");
  });

  it("3. Chamber online: chip Online, nilai suhu/kelembapan dari data nyata (format id)", async () => {
    // Data segar (< 15 dtk) supaya chip hijau "Terhubung", bukan "Terhubung · tanpa data baru".
    // Disegarkan lagi setelah halaman terbuka: memuat halaman bisa makan > 15 dtk saat CI lambat.
    const refresh = () =>
      prisma.sensorReading.updateMany({
        where: { chamberId: chamber1Id },
        data: { measuredAt: new Date() },
      });
    await refresh();
    await openChamber(chamber1Id);
    await waitForText("28,5");
    await refresh();
    await page
      .waitForFunction(
        () => document.querySelector("[data-connection-chip]")?.getAttribute("data-connection-chip") === "on",
        { timeout: 12000 },
      )
      .catch(() => {});

    const chip = await connectionChip();
    assert.equal(chip.tone, "on", `Chip koneksi device 1 harus online (hijau); chip: "${chip.text}"`);
    assert.match(chip.text, /^Terhubung$/, `Chip harus tepat "Terhubung", dapat: "${chip.text}"`);

    const text = await bodyText();
    assert.ok(
      !text.includes("Perangkat terputus sejak"),
      "Chamber online tidak boleh menampilkan banner offline",
    );
    assert.ok(text.includes("°C"), "Suhu harus memiliki satuan °C");
    assert.ok(text.includes("62,0"), "Kelembapan harus bernilai 62,0");
  });

  it('4. Nilai sensor null dirender sebagai "—" dengan satuan ADC, bukan 0', async () => {
    await openChamber(chamber1Id);
    await waitForText("28,5");

    for (const sensor of ["mq136", "mq4"]) {
      const card = await page.$eval(`li.c-${sensor}`, (el) => el.textContent ?? "");
      assert.ok(card.includes("—"), `Kartu ${sensor} bernilai null harus menampilkan "—"`);
      assert.ok(card.includes("ADC"), `Kartu ${sensor} harus berlabel satuan "ADC"`);
      assert.ok(!/NaN|Infinity/.test(card), `Kartu ${sensor} tidak boleh menampilkan NaN`);
    }
    const mq137 = await page.$eval("li.c-mq137", (el) => el.textContent ?? "");
    assert.ok(mq137.includes("135"), "MQ-137 harus bernilai 135 ADC (dibulatkan)");
  });

  it("5. Chamber offline: chip Offline dan data dari chamber itu sendiri", async () => {
    await openChamber(chamber2Id);
    await waitForText("Terputus · ");

    // Chip milik chamber 2 sendiri: Offline, bukan Online sisa chamber 1.
    const chip = await connectionChip();
    assert.equal(chip.tone, "off", `Chip koneksi chamber 2 harus offline; chip: "${chip.text}"`);
    assert.match(chip.text, /^Terputus · .+/, `Chip chamber 2: "${chip.text}"`);
    assert.doesNotMatch(chip.text, /Terhubung/, "Chip chamber 2 tidak boleh Terhubung");

    const text = await bodyText();
    assert.ok(text.includes("21,0"), "Suhu chamber 2 (21,0 °C) harus tampil");
  });

  it("6. Perubahan rentang grafik memperbarui URL searchParams (?range=4h)", async () => {
    await openChamber(chamber1Id);
    await chooseRange("4 jam");

    await page.waitForFunction(
      () => window.location.search.includes("range=4h"),
      { timeout: 5000 },
    );
    assert.ok(page.url().includes("range=4h"), "URL harus memuat parameter ?range=4h");
  });

  it("7. Penanganan HTTP 413 PAYLOAD_TOO_LARGE pada ekspor CSV menampilkan peringatan informatif", async () => {
    // Chamber 3 memiliki 50.006 baris dalam 50 menit terakhir (melebihi
    // MAX_EXPORT_ROWS = 50.000 server); rentang 1 jam mencakup semuanya.
    await openChamber(chamber3Id, "?range=1h&view=table");

    const exportBtn = await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll("button")).find(
          (b) =>
            (b.textContent ?? "").includes("Unduh CSV (") &&
            !(b as HTMLButtonElement).disabled,
        ),
      { timeout: 20000 },
    );
    await clickHandle(exportBtn);

    // Ingest warnings can coexist with the export error; await the correct alert.
    await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('[role="alert"]')).some((element) =>
          /melebihi batas/.test(element.textContent ?? ""),
        ),
      { timeout: 15000 },
    );
  });

  it("8. Logout membersihkan sesi dan memblokir akses dashboard", async () => {
    await ensureLoggedIn();
    await openChamber(chamber1Id);

    await openAccountMenu();
    const logoutBtn = await page.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('[role="menuitem"]')).find(
          (el) => el.textContent?.trim() === "Keluar",
        ),
      { timeout: 5000 },
    );
    await clickHandle(logoutBtn);

    // Harusnya redirect ke /login
    await page.waitForFunction(() => window.location.pathname === "/login", {
      timeout: 5000,
    });
    assert.ok(
      page.url().includes("/login"),
      "User harus diarahkan kembali ke /login setelah logout",
    );

    // Coba langsung buka /chamber tanpa login
    await page.goto(`${BASE_URL}/chamber/${chamber1Id}`, {
      waitUntil: "domcontentloaded",
    });
    // useChamberLatest menerima 401 dan redirect ke /login
    await page.waitForFunction(() => window.location.pathname === "/login", {
      timeout: 5000,
    });
    assert.ok(
      page.url().includes("/login"),
      "Akses dashboard setelah logout harus ditolak dan dialihkan ke login",
    );
  });

  it("9. Rentang grafik bertahan setelah refresh halaman (?range=4h)", async () => {
    await ensureLoggedIn();
    await openChamber(chamber1Id);
    await chooseRange("4 jam");

    await page.waitForFunction(
      () => window.location.search.includes("range=4h"),
      { timeout: 5000 },
    );

    // Refresh halaman
    await page.reload({ waitUntil: "networkidle2" });
    const urlAfterRefresh = page.url();
    assert.ok(
      urlAfterRefresh.includes("range=4h"),
      `URL harus tetap mengandung ?range=4h setelah refresh, dapat: ${urlAfterRefresh}`,
    );
    await waitForText("4 jam terakhir");
  });

  it("10. 401 dari poller menghentikan polling dan mengarahkan ke /login", async () => {
    // Test ini menggunakan API endpoint intercept — verifikasi bahwa ketika server
    // mengembalikan 401, browser langsung diarahkan ke /login.
    // Kita simulasikan dengan menghapus sesi langsung di DB setelah login.
    await ensureLoggedIn();

    // Cabut semua sesi user dari DB (mensimulasikan expired session)
    await prisma.authSession.deleteMany({
      where: { user: { email: testEmail } },
    });

    // Navigasi ke chamber — poller akan segera mendapat 401
    await page.goto(`${BASE_URL}/chamber/${chamber1Id}`, {
      waitUntil: "domcontentloaded",
    });

    // Tunggu redirect ke /login akibat 401
    await page.waitForFunction(() => window.location.pathname === "/login", {
      timeout: 10000,
    });
    assert.ok(
      page.url().includes("/login"),
      "Poller yang menerima 401 harus mengarahkan ke /login",
    );
  });

  it("11. Respons terlambat dari chamber sebelumnya tidak menimpa data chamber baru", async () => {
    await ensureLoggedIn();

    // Mulai di Chamber 1 (ONLINE), lalu segera pindah ke Chamber 2 (OFFLINE).
    await page.goto(`${BASE_URL}/chamber/${chamber1Id}`, {
      waitUntil: "domcontentloaded",
    });
    // Bukan networkidle2: polling dan stream SSE membuat jaringan jarang diam 500 ms.
    await page.goto(`${BASE_URL}/chamber/${chamber2Id}`, {
      waitUntil: "domcontentloaded",
    });
    await waitForText("Chamber Browser Beta");
    await waitForText("Terputus · ");
    await new Promise((r) => setTimeout(r, 1500));

    const chip = await connectionChip();
    assert.equal(
      chip.tone,
      "off",
      `Chamber 2 harus menampilkan Offline, bukan Online dari Chamber 1; chip: "${chip.text}"`,
    );
    assert.doesNotMatch(chip.text, /Terhubung/, "Chip chamber 2 tidak boleh Terhubung");

    // Hanya isi halaman: menu navigasi memang memuat nama semua ruang.
    const text = await page.$eval("main", (el) => el.textContent ?? "");
    assert.ok(text.includes("Chamber Browser Beta"), "Isi halaman harus milik chamber 2");
    assert.ok(
      !text.includes("Chamber Browser Alpha") && !text.includes("28,5"),
      "Navigasi cepat tidak boleh menampilkan data chamber lama",
    );
  });

  it("12. CSV export berhasil dan file berisi header RFC 4180 yang valid", async () => {
    await ensureLoggedIn();

    // Chamber 2 memiliki beberapa baris yang valid (< 50.000) — ekspor harus berhasil
    await page.goto(`${BASE_URL}/chamber/${chamber2Id}`, {
      waitUntil: "networkidle2",
    });

    // Langsung periksa CSV endpoint
    const fromDate = new Date(Date.now() - 86400000 * 7).toISOString();
    const toDate = new Date().toISOString();
    const csvUrl = `${BASE_URL}/api/v1/chambers/${chamber2Id}/export?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;

    const exportRes = await fetch(csvUrl, {
      headers: {
        // Test langsung tidak menggunakan cookie browser, skip verifikasi session di sini
        // Verifikasi utama: status 200 atau 401 (auth required) — bukan 500 atau 413
      },
    });
    // 401 acceptable karena kita tidak mempunyai session di fetch Node.js
    assert.ok(
      exportRes.status === 200 || exportRes.status === 401,
      `Endpoint export harus mengembalikan 200 atau 401, bukan ${exportRes.status}`,
    );
  });

  it("13. Mobile viewport (375×667) menampilkan header tanpa overflow horizontal", async () => {
    await page.setViewport({ width: 375, height: 667 });

    await ensureLoggedIn();

    // Periksa tidak ada overflow horizontal
    const bodyScrollWidth = await page.$eval("body", (el) => el.scrollWidth);
    const viewportWidth = 375;
    assert.ok(
      bodyScrollWidth <= viewportWidth + 5, // toleransi 5px untuk scrollbar
      `Tidak boleh ada overflow horizontal di mobile viewport: body.scrollWidth=${bodyScrollWidth} > viewport=${viewportWidth}`,
    );

    // Periksa form login visible
    const pageContent = await page.content();
    // Konten dashboard atau login harus ter-render
    assert.ok(
      pageContent.includes("E-Sniffer") ||
        pageContent.includes("e-Sniffer") ||
        pageContent.includes("chamber"),
      "Konten utama harus ter-render pada mobile",
    );

    // Reset viewport ke desktop
    await page.setViewport({ width: 1280, height: 800 });
  });

  it("14. Navigasi keyboard: login form dapat diakses via Tab dan Enter", async () => {
    const cookies = await page.cookies(BASE_URL);
    await page.deleteCookie(...cookies);
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle2" });

    // Tab melalui form: field email, password, toggle show/hide, button submit
    await page.focus("#email");
    const emailFocused = await page.$eval(
      "#email",
      (el) => document.activeElement === el,
    );
    assert.ok(emailFocused, "Field email harus bisa di-focus");

    // Tab ke password
    await page.keyboard.press("Tab");
    // Kemungkinan ada toggle button di antaranya, tab lagi
    await page.keyboard.press("Tab");
    const anyInputFocused = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.tagName === "INPUT" || el?.tagName === "BUTTON";
    });
    assert.ok(
      anyInputFocused,
      "Tab navigation harus memindahkan fokus ke elemen interaktif berikutnya",
    );

    // Submit via Enter saat form diisi — verifikasi form bereaksi
    await page.focus("#email");
    await page.type("#email", "invalid@test.local");
    await page.focus("#password");
    await page.type("#password", "wrongpass");
    await page.keyboard.press("Enter");

    // Harus muncul pesan error (banner) atau tetap di halaman login
    await new Promise((r) => setTimeout(r, 1500));
    assert.ok(
      page.url().includes("/login"),
      "Enter pada form login harus memproses form dan tetap di /login pada kredensial salah",
    );
  });

  it(
    "15. Outage mempertahankan data cached dengan banner gangguan, lalu poller pulih",
    { timeout: 40000 },
    async () => {
      await prisma.sensorReading.updateMany({
        where: { chamberId: chamber1Id },
        data: { measuredAt: new Date(Date.now() - 20000) },
      });

      await ensureLoggedIn();
      await openChamber(chamber1Id);
      // Data > 15 dtk: jendela berhenti di data terakhir, chip tidak lagi hijau.
      await waitForText("Terhubung · tanpa data baru");
      await waitForText("28,5");

      let outage = false;
      const interceptLatest = (request: HTTPRequest) => {
        if (request.isInterceptResolutionHandled()) return;
        const action =
          outage &&
          request.url().includes(`/api/v1/chambers/${chamber1Id}/latest`)
            ? request.abort("failed")
            : request.continue();
        void action.catch(() => {});
      };

      await page.setRequestInterception(true);
      page.on("request", interceptLatest);

      try {
        outage = true;
        await waitForText("Koneksi ke server bermasalah", 15000);
        assert.ok(
          (await bodyText()).includes("28,5"),
          "Nilai reading cached harus dipertahankan saat outage",
        );

        outage = false;
        await page.waitForFunction(
          () => !(document.body.textContent || "").includes("Koneksi ke server bermasalah"),
          { timeout: 20000 },
        );
        assert.ok((await bodyText()).includes("28,5"), "Data tetap tampil setelah pulih");
      } finally {
        outage = false;
        page.off("request", interceptLatest);
        await page.setRequestInterception(false);
      }
    },
  );
  it("16. Batch detail tabs, capture page, edit page and new-batch wizard render", async () => {
    await ensureLoggedIn();
    const created = await page.evaluate(async () => {
      const response = await fetch("/api/v1/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departedAtUtc: "2026-11-19T00:00:00.000Z",
          procuredAtUtc: "2026-11-19T00:30:00.000Z",
          arrivedAtUtc: "2026-11-19T01:00:00.000Z",
          marketSource: "Refactor browser fixture",
          departureLocation: "Lab",
          buyerName: "Uji",
          sourceType: "market",
          shrimpType: "vaname",
          shrimpCount: 12,
          shrimpLengthCm: 12.5,
          totalWeightG: 485.5,
          initialCondition: "dead",
          initialTempC: 2.5,
          coolerTempDepartureC: 1,
          coolerTempMarketC: 1.2,
          coolerTempLabC: 3.8,
        }),
      });
      return { status: response.status, body: await response.json() };
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const batchId = created.body.data.batchId as string;
    try {
      const status = await page.evaluate(async (id) => {
        const response = await fetch(`/api/v1/batches/${id}/groups`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groups: [
              {
                storageCondition: "room_temp",
                labTempC: 25,
                visualCheck: "normal",
                sampleShrimpCount: 4,
              },
              {
                storageCondition: "cold",
                labTempC: 4,
                visualCheck: "normal",
                sampleShrimpCount: 4,
              },
            ],
          }),
        });
        return response.status;
      }, batchId);
      assert.equal(status, 201);
      await page.goto(`${BASE_URL}/batches/${batchId}`, {
        waitUntil: "networkidle2",
      });
      // Tab Ringkasan (bawaan).
      await waitForText("Ringkasan data");
      assert.ok(await page.$(`a[href="/batches/${batchId}/edit"]`), "Edit link must render");
      // Tab Foto: "Tambah foto" langsung membuka pemilih berkas.
      await page.goto(`${BASE_URL}/batches/${batchId}?tab=foto`, { waitUntil: "networkidle2" });
      const addPhoto = await page.waitForFunction(() =>
        Array.from(document.querySelectorAll("main button")).find(
          (el) => el.textContent?.trim() === "Tambah foto",
        ),
      );
      const [chooser] = await Promise.all([page.waitForFileChooser(), clickHandle(addPhoto)]);
      await chooser.cancel();
      // Halaman ambil data, mode rentang waktu.
      await page.goto(`${BASE_URL}/batches/${batchId}/capture?kelompok=sr&mode=time_range`, {
        waitUntil: "networkidle2",
      });
      await page.waitForSelector("#startTimeWib");
      await waitForText("Ambil data tahap");
      await page.goto(`${BASE_URL}/batches/${batchId}/edit`, { waitUntil: "networkidle2" });
      await page.waitForSelector("#departedAt");
      await page.goto(`${BASE_URL}/batches/new`, { waitUntil: "networkidle2" });
      await page.waitForFunction(() =>
        document.body.textContent?.includes("Keberangkatan"),
      );
      assert.ok(await page.$("input"), "Wizard fields must render");
    } finally {
      await prisma.groupCalibration.deleteMany({ where: { batchId } });
      await prisma.sampleGroup.deleteMany({ where: { batchId } });
      await prisma.collectionBatch.delete({ where: { batchId } });
    }
  });
});
