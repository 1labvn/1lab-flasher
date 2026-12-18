(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  let api = null;

  const state = {
    settings: {}, ports: [], port: "", device: null, devicePort: "",
    file: null, ota: null, busy: false, started: 0, timer: 0, base: [1672, 941],
    rows: [{ on: true, address: "0x0000", path: "" }],
    pendingDetect: "",
  };

  // ---------- tiện ích giao diện ----------
  const fmtSize = (n) => n >= 1048576 ? (n / 1048576).toFixed(2) + " MB" : (n / 1024).toFixed(1) + " KB";
  const baseName = (p) => p.split(/[\\/]/).pop();

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  let toastTimer;
  function toast(text) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3500);
  }

  function confirmBox(text, title = "Xác nhận", yes = "Đồng ý", no = "Hủy") {
    return new Promise((resolve) => {
      $("#dialog-title").textContent = title;
      $("#dialog-yes").textContent = yes;
      $("#dialog-no").textContent = no;
      $("#dialog-text").textContent = text;
      $("#dialog").hidden = false;
      const done = (v) => { $("#dialog").hidden = true; resolve(v); };
      $("#dialog-yes").onclick = () => done(true);
      $("#dialog-no").onclick = () => done(false);
    });
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const area = el("textarea", { value: text });
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    toast("Đã sao chép");
  }

  const check = (result) => {
    if (result && result.error) { toast(result.error); return false; }
    return !!result && !result.cancelled;
  };

  // ---------- nhật ký ----------
  const MAX_LINES = 3000;
  function log(text, level = "", time = new Date().toTimeString().slice(0, 8)) {
    const box = $("#log");
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.append(el("div", { className: level }, el("time", { textContent: `[${time}]` }), el("span", { textContent: text })));
    while (box.childElementCount > MAX_LINES) box.firstChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
  }
  const logText = () => $$("#log div").map((d) => `${d.firstChild.textContent} ${d.lastChild.textContent}`).join("\r\n");

  // ---------- cổng và thiết bị ----------
  const portInfo = () => state.ports.find((p) => p.device === state.port);

  function renderPorts() {
    for (const select of $$(".port-select")) {
      select.replaceChildren(...(state.ports.length
        ? state.ports.map((p) => el("option", { value: p.device, textContent: `${p.device} (${p.description})` }))
        : [el("option", { value: "", textContent: "Không tìm thấy cổng kết nối" })]));
      select.value = state.port;
    }
    const rows = state.ports.map((p) => {
      const use = el("button", { textContent: "Kết nối" });
      use.onclick = () => { selectPort(p.device); showPage("dashboard"); detect(); };
      return el("tr", {}, el("td", { textContent: p.device }), el("td", { textContent: p.description }),
        el("td", { textContent: p.vidpid || "—" }), el("td", { textContent: p.serial || "—", className: "selectable" }), el("td", {}, use));
    });
    $("#device-rows").replaceChildren(...(rows.length ? rows : [emptyRow(5, "Chưa có thiết bị nào được cắm vào máy")]));
  }

  function renderDevice() {
    const p = portInfo();
    const d = state.device && state.devicePort === state.port ? state.device : null;
    const dash = (v) => v || "—";
    $("#status-pill").classList.toggle("off", !d);
    $("#status-pill b").textContent = d ? "Đã kết nối" : p ? "Chưa nhận diện" : "Chưa kết nối";
    $("#hero-name").textContent = d ? d.chip : p ? p.description : "Chưa có thiết bị";
    $("#hero-chip").textContent = $("#i-chip").textContent = dash(d?.chip);
    $("#hero-flash").textContent = $("#i-flash").textContent = dash(d?.flash);
    $("#hero-psram").textContent = $("#i-psram").textContent = dash(d?.psram);
    $("#hero-port").textContent = dash(state.port);
    $("#i-name").textContent = dash(d?.chip || p?.description);
    $("#i-vidpid").textContent = dash(p?.vidpid);
    const serial = p?.serial || (d?.mac || "");
    $("#i-serial").textContent = $("#i-serial").title = dash(serial);
    window.Mac?.sync();
  }

  function selectPort(port) {
    state.port = port;
    $$(".port-select").forEach((s) => (s.value = port));
    renderDevice();
  }

  function setPorts(ports, first = false) {
    const before = new Set(state.ports.map((p) => p.device));
    const changed = JSON.stringify(ports) !== JSON.stringify(state.ports);
    if (!changed && !first) return;
    state.ports = ports;
    const added = ports.filter((p) => p.esp && !before.has(p.device));
    for (const p of before) {
      if (!ports.some((x) => x.device === p) && p === state.devicePort) {
        state.device = null;
        state.devicePort = "";
        log(`Đã ngắt kết nối ${p}`);
      }
    }
    if (added.length) state.port = added[0].device;
    else if (!ports.some((p) => p.device === state.port)) state.port = ports[0]?.device || "";
    renderPorts();
    renderDevice();
    if (added.length && state.settings.auto_detect) state.pendingDetect = added[0].device;
  }

  async function detect(quiet = false) {
    if (!state.port) return toast("Chưa có cổng kết nối nào");
    check(await api.detect(state.port, quiet));
  }

  async function poll() {
    try {
      setPorts(await api.ports());
      if (state.pendingDetect && !state.busy && $("#monitor").hidden) {
        const port = state.pendingDetect;
        state.pendingDetect = "";
        if (port === state.port) await detect(true);
      }
    } finally { setTimeout(poll, 2000); }
  }

  // ---------- công việc và tiến trình ----------
  function setBusy(busy) {
    state.busy = busy;
    $$(".job").forEach((b) => (b.disabled = busy));
    $$(".btn.stop").forEach((b) => (b.disabled = !busy));
  }

  function setProgress(value, label) {
    const bar = $("#bar");
    bar.classList.toggle("busy", value < 0);
    if (value >= 0) {
      bar.style.width = value + "%";
      $("#percent").textContent = Math.floor(value) + "%";
      window.Mac?.progress(value);
    } else $("#percent").textContent = "…";
    if (label) setStatus(label + " …");
  }

  function setStatus(text, kind = "") {
    $("#status").className = kind;
    $("#status b").textContent = text;
  }

  const JOB_TEXT = {
    flash: ["Đang nạp firmware", "Nạp firmware thành công!"],
    ota: ["Đang nạp qua Wi-Fi", "Nạp OTA thành công!"],
    erase: ["Đang xoá flash", "Đã xoá flash"],
    detect: ["Đang nhận diện thiết bị", "Thiết bị đã sẵn sàng"],
    reset: ["Đang reset", "Đã reset thiết bị"],
    boot: ["Đang vào chế độ nạp", "Thiết bị đang ở chế độ Boot"],
    backup: ["Đang sao lưu flash", "Sao lưu hoàn tất"],
    merge: ["Đang gộp file", "Đã gộp file"],
    update: ["Đang cập nhật phần mềm", "Đang mở bản mới, phần mềm sẽ đóng lại"],
    web_download: ["Đang tải firmware", "Đã tải firmware, bấm Nạp để ghi vào thiết bị"],
  };

  function onJob(e) {
    const text = JOB_TEXT[e.name] || ["Đang xử lý", "Hoàn tất"];
    if (e.state === "start") {
      setBusy(true);
      setProgress(0);
      $("#bar").classList.remove("fail");
      setStatus(text[0] + " …");
      $("#speed").textContent = "—";
      state.started = performance.now();
      clearInterval(state.timer);
      state.timer = setInterval(() => ($("#elapsed").textContent = ((performance.now() - state.started) / 1000).toFixed(1) + " giây"), 100);
      window.Mac?.job(e);
      return;
    }
    clearInterval(state.timer);
    setBusy(false);
    $("#bar").classList.remove("busy");
    $("#elapsed").textContent = e.seconds + " giây";
    if (e.speed) $("#speed").textContent = e.speed + " KB/s";
    if (e.ok) {
      setProgress(100);
      setStatus(text[1], "ok");
    } else {
      $("#bar").classList.add("fail");
      setStatus(e.message, "fail");
      if (e.name === "detect") { state.device = null; renderDevice(); }
    }
    window.Mac?.job(e);
    if (page === "history") loadHistory();
    if (e.name === "web_download" && e.ok) useDownloaded(e);
  }

  function receive(events) {
    for (const e of events) {
      if (e.type === "log") log(e.text, e.level, e.time);
      else if (e.type === "window") document.body.classList.toggle("maximized", e.maximized);
      else if (e.type === "progress") setProgress(e.value, e.label);
      else if (e.type === "job") onJob(e);
      else if (e.type === "device") {
        const same = e.partial && state.devicePort === e.port ? state.device : {};
        const info = { ...same, ...e.info };
        if (info.chip) { state.device = info; state.devicePort = e.port; renderDevice(); }
      } else if (e.type === "serial") serialAppend(e.text);
      else if (e.type === "serial_closed") serialAppend(`\n--- ${e.message} ---\n`);
    }
  }

  // ---------- file ----------
  function showFile(kind, info) {
    const [name, size] = kind === "ota" ? ["#ota-name", "#ota-size"] : ["#file-name", "#file-size"];
    state[kind] = info;
    $(name).textContent = info ? info.name : "Chưa chọn file .bin";
    $(name).title = info ? info.path : "";
    $(name).classList.toggle("muted", !info);
    $(size).textContent = info ? fmtSize(info.size) : "";
    window.Mac?.sync();
  }

  async function chooseFile(kind) {
    const info = await api.pick_file();
    if (!info) return;
    showFile(kind, info);
    if (kind === "file") api.save_settings({ last_file: info.path });
  }

  const address = () => ($("#address").value === "custom" ? $("#address-custom").value.trim() : $("#address").value);

  function setAddress(value) {
    const known = [...$("#address").options].some((o) => o.value === value);
    $("#address").value = known ? value : "custom";
    $("#address-custom").hidden = known;
    if (!known) $("#address-custom").value = value;
  }

  // Địa chỉ bootloader khác nhau theo dòng chip
  function suggestAddress(name) {
    const n = name.toLowerCase();
    const chip = (state.device?.chip || n).toLowerCase().replace(/-/g, "");
    if (n.includes("bootloader")) return /esp32(p4|c5)/.test(chip) ? "0x2000" : /esp32(s3|c|h)/.test(chip) ? "0x0000" : "0x1000";
    if (n.includes("partition")) return "0x8000";
    if (n.includes("ota_data")) return "0xe000";
    if (n.includes("merged") || n.includes("factory")) return "0x0000";
    return "0x10000";
  }

  function renderRows() {
    $("#rows").replaceChildren(...state.rows.map((row, index) => {
      const on = el("input", { type: "checkbox", checked: row.on });
      on.onchange = () => (row.on = on.checked);
      const addr = el("input", { value: row.address, spellcheck: false });
      addr.oninput = () => (row.address = addr.value.trim());
      const name = el("span", { textContent: row.path ? baseName(row.path) : "Bấm để chọn file .bin", className: row.path ? "" : "muted" });
      const file = el("div", { className: "field file", title: row.path }, name);
      file.onclick = async () => {
        const info = await api.pick_file();
        if (!info) return;
        row.path = info.path;
        row.address = suggestAddress(info.name);
        renderRows();
      };
      const remove = el("button", { className: "remove", innerHTML: icon("x"), title: "Bỏ dòng này" });
      remove.onclick = () => { state.rows.splice(index, 1); renderRows(); };
      return el("div", { className: "line" }, el("label", { className: "check" }, on, el("span")),
        el("div", { className: "field addr" }, addr), file, remove);
    }));
  }

  const multiSegments = () => state.rows.filter((r) => r.on).map((r) => ({ address: r.address, path: r.path }));

  async function startFlash(segments, erase, verify) {
    if (!state.port) return toast("Chưa chọn cổng kết nối");
    if (!segments.length || segments.some((s) => !s.path)) return toast("Hãy chọn file firmware");
    const lowest = Math.min(...segments.map((s) => Number(s.address) || 0));
    if (erase && lowest > 0x2000 &&
        !(await confirmBox(`Xoá toàn bộ flash rồi chỉ ghi từ 0x${lowest.toString(16)} sẽ làm mất bootloader và bảng phân vùng, thiết bị có thể không khởi động. Vẫn tiếp tục?`))) return;
    const single = segments.length === 1 && state.file?.path === segments[0].path ? state.file.size : 0;
    window.Mac?.plan(single, verify);
    check(await api.flash({ port: state.port, baud: +$("#baud").value, erase, verify, segments }));
  }

  // ---------- các trang ----------
  let page = "dashboard";
  const emptyRow = (cols, text) => el("tr", {}, el("td", { colSpan: cols, className: "empty", textContent: text }));

  async function loadLibrary() {
    $("#library-path").textContent = state.settings.library_dir;
    const files = await api.library();
    const rows = files.map((f) => {
      const use = el("button", { textContent: "Chọn để nạp" });
      use.onclick = () => {
        showFile("file", { path: f.path, name: baseName(f.path), size: f.size });
        api.save_settings({ last_file: f.path });
        showPage("dashboard");
        showTab("single");
      };
      return el("tr", {}, el("td", { textContent: f.name }), el("td", { textContent: fmtSize(f.size) }), el("td", { textContent: f.modified }), el("td", {}, use));
    });
    $("#library-rows").replaceChildren(...(rows.length ? rows : [emptyRow(4, "Thư viện trống. Bấm “Thêm firmware” để chép file .bin vào đây.")]));
  }

  async function loadWeb() {
    const body = $("#web-rows");
    body.replaceChildren(emptyRow(6, "Đang lấy danh sách từ 1lab.vn …"));
    const result = await api.web_firmwares();
    if (result.error) return body.replaceChildren(emptyRow(6, result.error));
    const rows = result.items.map((f) => {
      const get = el("button", { textContent: "Tải & chọn", className: "job", disabled: state.busy || !f.file });
      if (!f.file) { get.textContent = "Chưa có file"; get.classList.remove("job"); }
      get.onclick = async () => check(await api.web_download(f.slug));
      const name = el("td", { textContent: f.name + (f.channel === "beta" ? " (Beta)" : ""), title: f.summary });
      return el("tr", {}, name, ...[f.device || "—", f.version, f.file?.flash_address || "—", f.file ? fmtSize(f.file.size) : "—"].map((v) => el("td", { textContent: v })), el("td", {}, get));
    });
    body.replaceChildren(...(rows.length ? rows : [emptyRow(6, "Website chưa có firmware nào")]));
  }

  // Firmware vừa tải: điền sẵn file và địa chỉ, tắt "xoá flash" để không mất dữ liệu ngoài ý muốn
  function useDownloaded(e) {
    showFile("file", e.file);
    setAddress(e.address === "0x0" ? "0x0000" : e.address);
    $("#erase").checked = false;
    showPage("dashboard");
    showTab("single");
    log(`Địa chỉ nạp: ${e.address}${e.device ? `, dành cho: ${e.device}` : ""}. Hãy kiểm tra đúng thiết bị trước khi nạp.`);
  }

  async function loadHistory() {
    const items = await api.history();
    const rows = items.map((h) => el("tr", {}, ...[h.time, h.method, h.target, h.file, fmtSize(h.size), h.seconds + " s"].map((v) => el("td", { textContent: v })),
      el("td", { textContent: h.result, className: h.ok ? "good" : "bad" })));
    $("#history-rows").replaceChildren(...(rows.length ? rows : [emptyRow(7, "Chưa có lần nạp nào")]));
  }

  function showPage(name) {
    page = name;
    $$("#nav button[data-page]").forEach((b) => b.classList.toggle("active", b.dataset.page === name));
    $$(".page").forEach((p) => p.classList.toggle("active", p.id === "page-" + name));
    if (name === "firmware") { loadWeb(); loadLibrary(); }
    if (name === "history") loadHistory();
    window.Mac?.nav(page, currentTab());
  }

  const currentTab = () => $(".tab.active").id.slice(4);

  function showTab(name) {
    $$("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    $$(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + name));
    window.Mac?.nav(page, name);
  }

  function applySettings(s) {
    state.settings = s;
    $$("[data-setting]").forEach((input) => {
      if (input.type === "checkbox") input.checked = s[input.dataset.setting];
      else input.value = s[input.dataset.setting];
    });
  }

  async function saveSetting(key, value) { applySettings(await api.save_settings({ [key]: value })); }

  // ---------- cập nhật phần mềm ----------
  let update = null;

  async function offerUpdate() {
    if (!update || !$("#dialog").hidden) return;
    const notes = update.notes ? `\n\n${update.notes}` : "";
    const how = state.mac ? "Phần mềm sẽ tải file .dmg, mở ra rồi đóng lại. Hãy kéo 1LAB Flasher vào Applications và mở lại."
      : "Phần mềm sẽ tải bộ cài, đóng lại và tự mở sau khi cập nhật.";
    const yes = await confirmBox(`Đã có phiên bản v${update.version}.${notes}\n\n${how}`,
      "Cập nhật phần mềm", "Cập nhật ngay", "Để sau");
    if (!yes) return;
    showPage("dashboard");
    check(await api.install_update());
  }

  async function checkUpdate(manual) {
    const status = $("#update-status");
    if (manual) status.textContent = "Đang kiểm tra …";
    const result = await api.check_update();
    if (result.error) {
      const text = result.error === "no_url" ? "Chưa có địa chỉ cập nhật." : result.error;
      if (manual) status.textContent = text;
      else if (result.error !== "no_url") log(text);
      return;
    }
    update = result.latest ? null : result;
    $("#update-badge").hidden = !update;
    window.Mac?.update(!!update);
    status.textContent = update ? `Có bản mới v${update.version}` : `Bạn đang dùng bản mới nhất (v${result.version})`;
    if (update) {
      $("#update-badge").textContent = `Cập nhật v${update.version}`;
      log(`Có phiên bản mới v${update.version}`, "ok");
      if (manual) offerUpdate();
    }
  }

  // ---------- Serial Monitor ----------
  function serialAppend(text) {
    const out = $("#monitor-out");
    const stick = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
    out.append(text.replace(/\x1b\[[0-9;]*m/g, "").replace(/\r/g, ""));
    if (out.textContent.length > 200000) out.textContent = out.textContent.slice(-150000);
    if (stick) out.scrollTop = out.scrollHeight;
  }

  async function openMonitor() {
    const result = await api.monitor_open(state.port, +$("#monitor-baud").value);
    if (!check(result)) return false;
    $("#monitor-port").textContent = "– " + state.port;
    $("#monitor").hidden = false;
    $("#monitor-in").focus();
    return true;
  }

  // ---------- thu phóng theo cửa sổ ----------
  function fit() {
    const scale = Math.min(innerWidth / state.base[0], innerHeight / state.base[1]);
    const app = $("#app");
    app.style.transform = `scale(${scale})`;
    app.style.width = innerWidth / scale + "px";
    app.style.height = innerHeight / scale + "px";
  }
  addEventListener("resize", fit);
  fit();

  // ---------- gắn sự kiện ----------
  function bind() {
    $("#win-min").onclick = () => api.minimize();
    $("#win-max").onclick = () => api.toggle_maximize();
    $("#win-close").onclick = () => api.close();
    $("#titlebar").ondblclick = (e) => { if (!state.mac && !e.target.closest("button")) api.toggle_maximize(); };

    $$("#nav button[data-page]").forEach((b) => (b.onclick = () => showPage(b.dataset.page)));
    $$("#tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
    $$(".port-select").forEach((s) => (s.onchange = () => selectPort(s.value)));
    $("#copy-port").onclick = () => state.port && copy(state.port);

    $("#browse").onclick = $("#file-box").onclick = () => chooseFile("file");
    $("#ota-browse").onclick = $("#ota-box").onclick = () => chooseFile("ota");
    $("#address").onchange = () => {
      const custom = $("#address").value === "custom";
      $("#address-custom").hidden = !custom;
      if (custom) $("#address-custom").focus();
      else api.save_settings({ address: address() });
    };
    $("#address-custom").onchange = () => api.save_settings({ address: address() });
    $("#baud").onchange = () => saveSetting("baud", +$("#baud").value);
    $("#erase").onchange = () => saveSetting("erase", $("#erase").checked);
    $("#verify").onchange = () => saveSetting("verify", $("#verify").checked);

    $("#flash").onclick = () => startFlash(state.file ? [{ address: address(), path: state.file.path }] : [], $("#erase").checked, $("#verify").checked);
    $("#erase-flash").onclick = async () => {
      if (!state.port) return toast("Chưa chọn cổng kết nối");
      if (await confirmBox(`Xoá toàn bộ flash của thiết bị trên ${state.port}? Không thể khôi phục.`)) check(await api.erase(state.port, +$("#baud").value));
    };
    $$(".btn.stop").forEach((b) => (b.onclick = () => api.stop()));

    $("#add-row").onclick = () => { state.rows.push({ on: true, address: "0x10000", path: "" }); renderRows(); };
    $("#load-args").onclick = async () => {
      const result = await api.load_flasher_args();
      if (!result || !check(result)) return;
      state.rows = result.rows.map((r) => ({ on: true, ...r }));
      renderRows();
    };
    $("#flash-multi").onclick = () => startFlash(multiSegments(), $("#multi-erase").checked, $("#multi-verify").checked);
    $("#merge").onclick = async () => {
      const chip = (state.device && state.devicePort === state.port ? state.device.chip : "").toLowerCase().replace(/-/g, "");
      if (!chip) return toast("Hãy kết nối thiết bị trước để biết loại chip cần gộp");
      check(await api.utility("merge", "", 0, { chip, segments: multiSegments() }));
    };

    $("#ota-start").onclick = async () => check(await api.ota_upload({
      host: $("#ota-host").value, port: $("#ota-port").value, password: $("#ota-password").value,
      path: state.ota?.path || "", filesystem: $("#ota-fs").checked,
    }));

    $$("[data-util]").forEach((b) => (b.onclick = async () => {
      const action = b.dataset.util;
      const extra = action === "image_info" ? { segments: state.file ? [{ address: "0x0", path: state.file.path }] : [] } : {};
      check(await api.utility(action, state.port, +$("#baud").value, extra));
    }));

    $("#log-clear").onclick = () => $("#log").replaceChildren();
    $("#log-copy").onclick = () => copy(logText());
    $("#log-save").onclick = async () => { if (check(await api.save_text(logText(), "1lab-flasher-log.txt"))) toast("Đã lưu log"); };

    $("#q-reset").onclick = async () => state.port ? check(await api.reset_device(state.port)) : toast("Chưa chọn cổng kết nối");
    $("#q-boot").onclick = async () => state.port ? check(await api.boot_mode(state.port)) : toast("Chưa chọn cổng kết nối");
    $("#q-test").onclick = () => { showPage("dashboard"); detect(); };
    $("#q-monitor").onclick = openMonitor;
    $("#store").onclick = async () => {
      const result = await api.open_store();
      if (result.error) { showPage("settings"); toast("Chưa có địa chỉ Kho Firmware. Hãy nhập trong Cài đặt."); }
    };

    $("#monitor-close").onclick = async () => { $("#monitor").hidden = true; await api.monitor_close(); };
    $("#monitor-clear").onclick = () => ($("#monitor-out").textContent = "");
    $("#monitor-save").onclick = () => api.save_text($("#monitor-out").textContent, "serial-log.txt").then(check);
    $("#monitor-baud").onchange = async () => { await saveSetting("monitor_baud", +$("#monitor-baud").value); await openMonitor(); };
    $("#monitor-form").onsubmit = async (e) => {
      e.preventDefault();
      if (check(await api.monitor_send($("#monitor-in").value + "\r\n"))) $("#monitor-in").value = "";
    };

    $("#refresh-ports").onclick = async () => { setPorts(await api.ports()); toast("Đã quét lại cổng"); };
    $("#library-add").onclick = async () => { const r = await api.library_import(); if (r && check(r)) loadLibrary(); };
    $("#web-refresh").onclick = loadWeb;
    $("#library-open").onclick = () => api.library_open().then(check);
    $("#history-clear").onclick = async () => { if (await confirmBox("Xoá toàn bộ lịch sử nạp?")) { await api.clear_history(); loadHistory(); } };
    $$("[data-setting]").forEach((input) => (input.onchange = () => {
      let value = input.type === "checkbox" ? input.checked : input.value.trim();
      if (input.type === "number") value = Math.min(50, Math.max(1, parseInt(value, 10) || 7));
      saveSetting(input.dataset.setting, value);
    }));
    $("#check-update").onclick = () => checkUpdate(true);
    $("#update-badge").onclick = () => (state.busy ? toast("Hãy đợi tác vụ hiện tại chạy xong") : offerUpdate());
    $("#pick-library").onclick = async () => { const dir = await api.pick_folder(); if (dir) saveSetting("library_dir", dir); };

    $$(".edge").forEach((edge) => (edge.onmousedown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation(); // không để vùng kéo thanh tiêu đề bắt sự kiện
      api.start_resize(edge.dataset.edge);
    }));
  }

  async function start() {
    api = window.pywebview.api;
    const boot = await api.init();
    $("#version").textContent = "v" + boot.version;
    state.mac = boot.platform === "mac";
    if (state.mac) {
      state.base = [1443, 924];
      window.Mac.setup({
        state, fmtSize, showPage, showTab, confirm: confirmBox, api: () => api,
        clearFile: () => { showFile("file", null); api.save_settings({ last_file: "" }); },
        notify: () => (!update ? toast("Không có thông báo mới") : state.busy ? toast("Hãy đợi tác vụ hiện tại chạy xong") : offerUpdate()),
      });
      fit();
    }
    applySettings(boot.settings);
    const s = boot.settings;
    $("#baud").value = String(s.baud);
    $("#monitor-baud").value = String(s.monitor_baud);
    $("#erase").checked = s.erase;
    $("#verify").checked = s.verify;
    $("#ota-host").value = s.ota_host;
    $("#ota-port").value = s.ota_port;
    setAddress(s.address);
    showFile("file", await api.file_info(s.last_file));
    bind();
    renderRows();
    setBusy(false);
    setPorts(boot.ports, true);
    log(`1LAB Flasher v${boot.version} đã sẵn sàng`);
    log(`Hệ điều hành: ${boot.os}`);
    if (s.auto_detect && portInfo()?.esp) state.pendingDetect = state.port;
    poll();
    if (s.auto_update) checkUpdate(false);
  }

  window.App = { receive };
  if (window.pywebview?.api?.init) start();
  else addEventListener("pywebviewready", start, { once: true });
})();
