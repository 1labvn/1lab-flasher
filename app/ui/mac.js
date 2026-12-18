// Giao diện kiểu macOS: sắp xếp lại các phần tử sẵn có, giữ nguyên id để app.js dùng chung.
(() => {
  const $ = (s) => document.querySelector(s);
  const node = (html) => {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstChild;
  };
  const ic = (name) => `<i>${icon(name)}</i>`;
  let ctx = null;
  const job = { name: "", total: 0, span: 100 };

  function sidebar() {
    $("#nav [data-page=dashboard] i").innerHTML = icon("home");
    // Thanh tab bị ẩn trên macOS nên Dashboard phải đưa về màn nạp một file
    $("#nav [data-page=dashboard]").addEventListener("click", () => ctx.showTab("single"));
    $("#nav [data-page=devices] i").innerHTML = icon("usb");
    const extra = node('<div id="nav-extra"></div>');
    for (const [tab, name, label] of [["ota", "wifi", "OTA (Wi-Fi)"], ["tools", "tools", "Tiện ích"]]) {
      const b = node(`<button data-mac-tab="${tab}">${ic(name)}${label}</button>`);
      b.onclick = () => { ctx.showPage("dashboard"); ctx.showTab(tab); };
      extra.append(b);
    }
    $("#nav").append(extra);
  }

  function header() {
    const bar = $("#titlebar");
    const title = node('<div class="mac-title pywebview-drag-region"></div>');
    title.append(bar.querySelector("h1"), node('<p class="pywebview-drag-region">Công cụ nạp firmware đa nền tảng</p>'));
    bar.prepend(title);
    const tools = node(`<div class="mac-tools">
      <span class="mac-os">${ic("apple")}macOS</span>
      <button id="mac-help" title="Hướng dẫn nhanh">${ic("help")}</button>
      <button id="mac-bell" title="Thông báo">${ic("bell")}<em id="mac-count" hidden>1</em></button>
      <button id="mac-home" title="Mở 1lab.vn">${ic("user")}</button>
    </div>`);
    bar.insertBefore($("#version"), bar.querySelector(".window-buttons"));
    bar.insertBefore(tools, bar.querySelector(".window-buttons"));
    $("#mac-help").onclick = () => ctx.confirm(
      "1. Cắm board bằng cáp USB có truyền dữ liệu.\n2. Chọn file firmware (.bin) và cổng.\n3. Bấm “Nạp Firmware”.\n\n" +
      "Không thấy cổng: thử cáp khác, hoặc cài driver CP210x / CH340 của hãng.\n" +
      "Không kết nối được: giữ nút BOOT trên board khi bắt đầu nạp.", "Hướng dẫn nhanh", "Đã hiểu", "Đóng");
    $("#mac-bell").onclick = () => ctx.notify();
    $("#mac-home").onclick = () => ctx.api().open_home();
  }

  function hero() {
    const box = $(".hero-port");
    const row = (name, label, id) =>
      `<div class="mac-row">${ic(name)}<div><label>${label}</label><b id="${id}">—</b></div></div>`;
    const port = $("#hero-port"), copy = $("#copy-port");
    box.innerHTML = row("usb", "Cổng kết nối", "mac-port") + row("gauge", "Baud rate", "mac-baud") +
      row("ring-check", "Trạng thái", "mac-state");
    box.querySelector("#mac-port").replaceWith(port);
    port.after(copy);
    $(".hero > img").src = "assets/board-mac.png";
  }

  function firmwarePanel() {
    const tab = $("#tab-single");
    tab.querySelector(".title").innerHTML = `${ic("upload")}Chọn firmware`;
    const clear = node(`<button id="mac-clear" title="Bỏ file đã chọn">${ic("x")}</button>`);
    clear.onclick = (e) => { e.stopPropagation(); ctx.clearFile(); };
    $("#file-box").append(clear);
    $("#file-box > i").innerHTML = icon("file");

    const grid = tab.querySelector(".grid3");
    const [port, baud, address] = grid.children;
    port.querySelector("label").innerHTML = `${ic("usb")}Thiết bị USB`;
    baud.querySelector("label").innerHTML = `${ic("gauge")}Baud rate`;
    address.querySelector("label").innerHTML = `${ic("layers")}Địa chỉ nạp`;
    grid.append(port, address, baud);

    const checks = tab.querySelector(".checks");
    const option = (id, text, title) =>
      node(`<label class="check" title="${title}"><input type="checkbox" id="${id}"><span></span>${text}</label>`);
    const keep = option("mac-keep", "Giữ dữ liệu (Keep data)", "Không xoá toàn bộ flash. Vùng bị file ghi đè vẫn thay đổi.");
    const multi = option("mac-multi", "Nạp nhiều phân vùng (Advanced)", "Nạp nhiều file theo địa chỉ");
    const [erase, verify] = checks.children;
    erase.lastChild.textContent = "Xóa flash trước khi nạp (Erase)";
    verify.lastChild.textContent = "Xác minh sau khi nạp (Verify)";
    checks.append(erase, keep, verify, multi);

    const more = node(`<button id="mac-more" aria-expanded="true">${ic("chevron")}Tùy chọn nâng cao</button>`);
    more.onclick = () => {
      checks.hidden = !checks.hidden;
      more.setAttribute("aria-expanded", String(!checks.hidden));
    };
    tab.insertBefore(more, checks);

    const eraseBox = $("#erase"), keepBox = $("#mac-keep");
    keepBox.onchange = () => { eraseBox.checked = !keepBox.checked; eraseBox.dispatchEvent(new Event("change")); };
    eraseBox.addEventListener("change", () => (keepBox.checked = !eraseBox.checked));
    $("#mac-multi").onchange = () => { $("#mac-multi").checked = false; ctx.showTab("multi"); };
    $("#erase-flash").lastChild.textContent = "Xóa Flash (Erase)";
  }

  function progressPanel() {
    const panel = node(`<div class="panel mac-progress"><h4>${ic("layers")}Tiến trình</h4></div>`);
    const status = $(".status-row");
    const [state, time, speed] = status.children;
    const stat = (el, name, label) => {
      const value = el.querySelector("em");
      el.innerHTML = `${ic(name)}<div><label>${label}</label></div>`;
      el.querySelector("div").append(value);
    };
    stat(time, "clock", "Thời gian");
    stat(speed, "gauge", "Tốc độ");
    const written = node(`<span class="stat">${ic("database")}<div><label>Đã ghi</label><em id="written">—</em></div></span>`);
    status.append(time, written, speed, state);
    panel.append($(".progress-row"), status);
    $("#page-dashboard").insertBefore(panel, $(".console"));
  }

  function consolePanel() {
    const head = $(".console-head");
    for (const id of ["log-clear", "log-copy", "log-save"]) {
      const b = $("#" + id);
      b.title = b.textContent.trim();
      b.lastChild.textContent = "";
    }
    const expand = node(`<button id="log-expand" title="Phóng to nhật ký">${ic("expand")}</button>`);
    expand.onclick = () => $(".console").classList.toggle("expanded");
    head.append(expand);
    $(".console").append(node(`<div id="mac-done" hidden>${ic("check")}<div><b></b><p></p></div></div>`));
  }

  function wording() {
    $("#page-devices .page-head p").textContent = "Các cổng USB serial đang có trên máy";
    $("#page-devices th").textContent = "Cổng";
    $("#tab-single .grid3 select").title = "Cổng USB serial";
    $("#tab-multi .inline label").textContent = "Cổng";
    // Thao tác nhanh nằm ở trang Devices vì bản macOS không có cột bên phải
    const quick = $("#info .quick");
    $("#page-devices").append(quick);
  }

  function sync() {
    const d = ctx.state;
    $("#mac-baud").textContent = $("#baud").value;
    $("#mac-keep").checked = !$("#erase").checked;
    const ready = d.device && d.devicePort === d.port;
    const state = $("#mac-state");
    state.textContent = d.busy ? "Đang xử lý …" : ready ? "Sẵn sàng nạp firmware" : d.port ? "Chưa nhận diện thiết bị" : "Chưa cắm thiết bị";
    state.classList.toggle("good", !!ready && !d.busy);
    const file = d.file;
    $("#mac-clear").hidden = !file;
    $("#file-size").textContent = file ? `Binary file · ${ctx.fmtSize(file.size)}` : "Bấm để chọn file .bin";
  }

  window.Mac = {
    setup(context) {
      ctx = context;
      document.body.classList.add("mac");
      sidebar();
      header();
      hero();
      firmwarePanel();
      wording();
      progressPanel();
      consolePanel();
      $("#baud").addEventListener("change", sync);
      $("#erase").addEventListener("change", sync);
    },
    sync() { if (ctx) sync(); },
    nav(page, tab) {
      if (!ctx) return;
      const extra = page === "dashboard" && (tab === "ota" || tab === "tools");
      document.querySelectorAll("[data-mac-tab]").forEach((b) => b.classList.toggle("active", extra && b.dataset.macTab === tab));
      if (extra) $("#nav [data-page=dashboard]").classList.remove("active");
      else if (page === "dashboard") $("#nav [data-page=dashboard]").classList.add("active");
      $("#page-dashboard").dataset.tab = tab;
    },
    update(available) {
      if (ctx) $("#mac-count").hidden = !available;
    },
    // Ghi nhận tổng dung lượng của lần nạp để tính ô "Đã ghi"
    plan(total, verify) { job.total = total; job.span = verify ? 80 : 100; },
    progress(value) {
      if (!ctx || value < 0 || !/^(flash|ota)$/.test(job.name) || !job.total) return;
      $("#written").textContent = ctx.fmtSize(job.total * Math.min(1, value / (job.name === "ota" ? 100 : job.span)));
    },
    job(e) {
      if (!ctx) return;
      const done = $("#mac-done");
      if (e.state === "start") {
        job.name = e.name;
        done.hidden = true;
        $("#written").textContent = "—";
      } else if (e.ok && /^(flash|ota)$/.test(e.name)) {
        $("#status b").textContent = "Hoàn tất";
        done.querySelector("b").textContent = e.name === "ota" ? "Nạp OTA thành công!" : "Nạp firmware thành công!";
        done.querySelector("p").textContent = `Thời gian: ${e.seconds} giây  |  Tốc độ: ${e.speed || "—"} KB/s`;
        done.hidden = false;
        if (job.total) $("#written").textContent = ctx.fmtSize(job.total);
      }
      sync();
    },
  };
})();
