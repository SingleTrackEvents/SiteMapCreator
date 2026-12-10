/*
 * Download PDF: draws the print layout page to an image and wraps it in a
 * PDF of the chosen paper size and orientation. Unlike the browser's print
 * dialog, the page can never come out sideways or on the wrong paper.
 * The two libraries load only when the button is first used.
 */
(function () {
  'use strict';
  var SMC = window.SMC = window.SMC || {};

  var LIBS = [
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js'
  ];
  var PAPER_MM = { A3: [420, 297], A4: [297, 210] };
  var loading = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function loadLibs() {
    if (!loading) loading = Promise.all(LIBS.map(loadScript)).catch(function (e) { loading = null; throw e; });
    return loading;
  }

  // Wait until every map tile on the page has finished loading.
  function tilesReady() {
    return new Promise(function (resolve) {
      var start = Date.now();
      (function check() {
        var imgs = document.querySelectorAll('#map img.leaflet-tile');
        var pending = Array.prototype.some.call(imgs, function (i) { return !i.complete; });
        if (!pending || Date.now() - start > 15000) resolve();
        else setTimeout(check, 200);
      })();
    });
  }

  function fileName() {
    var name = (document.getElementById('pp-title').textContent || 'site-map').trim();
    var size = document.getElementById('paper-size').value;
    return name.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').slice(0, 80) + ' ' + size + '.pdf';
  }

  function download(button) {
    var label = button.textContent;
    button.disabled = true;
    button.textContent = 'Making PDF...';
    var page = document.getElementById('page');
    var size = document.getElementById('paper-size').value;
    var orient = document.getElementById('paper-orientation').value;
    var mm = PAPER_MM[size].slice();
    if (orient === 'portrait') mm.reverse();
    var w = parseFloat(page.style.width), h = parseFloat(page.style.height);

    return loadLibs()
      .then(tilesReady)
      .then(function () {
        return window.htmlToImage.toCanvas(page, {
          width: w,
          height: h,
          pixelRatio: 2.5,
          backgroundColor: '#ffffff',
          // Draw the page at full size, not the scaled-down preview.
          style: { transform: 'none', position: 'static', inset: 'auto', left: '0', top: '0', margin: '0', boxShadow: 'none' },
          skipFonts: true,
          cacheBust: false
        });
      })
      .then(function (canvas) {
        var jsPDF = window.jspdf.jsPDF;
        var pdf = new jsPDF({ orientation: orient, unit: 'mm', format: size.toLowerCase(), compress: true });
        pdf.setProperties({ title: document.getElementById('pp-title').textContent || 'Site map', creator: 'SingleTrack Site Map Creator' });
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, mm[0], mm[1]);
        pdf.save(fileName());
      })
      .catch(function (e) {
        console.error(e);
        alert('Sorry, the PDF could not be made (' + (e && e.message || e) + '). You can still use Print and choose Save as PDF.');
      })
      .then(function () {
        button.disabled = false;
        button.textContent = label;
      });
  }

  SMC.pdf = { download: download };
})();
