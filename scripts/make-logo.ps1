# Maakt assets\logo-darts.png: het clublogo met een dartbord in plaats van de voetbal.
# Neemt de tekst uit assets\logo-source.png over, tekent het dartbord in dezelfde stijl
# (witte vlakken met smalle tussenruimtes, lensvormige buitenrand) en laat de tekst het bord
# 'uitsparen', net zoals bij de bal. Uitvoeren: powershell -File scripts\make-logo.ps1
param([int]$Scale = 4)
$root = Join-Path $PSScriptRoot '..'
$src = (Resolve-Path (Join-Path $root 'assets\logo-source.png')).Path
$dst = Join-Path (Resolve-Path (Join-Path $root 'assets')).Path 'logo-darts.png'

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public static class DartLogo {
  // ---- Dartbord-maten (in pixels van het bijgesneden logo) ----
  const float CX = 162f, CY = 171f;          // middelpunt (waar de bal stond)
  const float R_BULL = 10f, R_OUTER_BULL = 21f;
  const float R_TREBLE_IN = 80f, R_TREBLE_OUT = 95f;
  const float R_DOUBLE_IN = 128f, R_DOUBLE_OUT = 143f;
  const float R_LENS = 156f, LENS_THICK = 8f; // buitenrand van lensvormige streepjes
  const float GAP = 3.2f;                     // tussenruimte tussen de vlakken

  static byte[] Alpha(Bitmap b) {
    int w = b.Width, h = b.Height; var a = new byte[w * h];
    var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var row = new byte[w * 4];
    for (int y = 0; y < h; y++) {
      System.Runtime.InteropServices.Marshal.Copy(d.Scan0 + y * d.Stride, row, 0, w * 4);
      for (int x = 0; x < w; x++) a[y * w + x] = row[x * 4 + 3];
    }
    b.UnlockBits(d); return a;
  }

  public static string Build(string src, string dst, int scale) {
    var full = new Bitmap(src);
    var fa = Alpha(full);
    int fw = full.Width, fh = full.Height, x0 = fw, y0 = fh, x1 = 0, y1 = 0;
    for (int y = 0; y < fh; y++) for (int x = 0; x < fw; x++) if (fa[y * fw + x] > 8) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    int w = x1 - x0 + 1, h = y1 - y0 + 1;
    var a = new byte[w * h];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) a[y * w + x] = fa[(y + y0) * fw + x + x0];

    // ---- Verbonden vormen zoeken ----
    var lab = new int[w * h]; var boxes = new List<int[]>(); var q = new Queue<int>(); int n = 0;
    for (int i = 0; i < w * h; i++) {
      if (a[i] < 40 || lab[i] != 0) continue;
      n++; lab[i] = n; q.Enqueue(i); int mx = w, my = h, Mx = 0, My = 0;
      while (q.Count > 0) {
        int p = q.Dequeue(), x = p % w, y = p / w;
        if (x < mx) mx = x; if (x > Mx) Mx = x; if (y < my) my = y; if (y > My) My = y;
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          int xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          int j = yy * w + xx; if (a[j] >= 40 && lab[j] == 0) { lab[j] = n; q.Enqueue(j); } }
      }
      boxes.Add(new[] { mx, my, Mx, My });
    }

    // ---- Tekst herkennen: drie regels rechts van de bal ----
    var isText = new bool[n + 1]; int firstE = -1, secondE = -1;
    for (int k = 1; k <= n; k++) {
      var b = boxes[k - 1]; int bw = b[2] - b[0], bh = b[3] - b[1];
      bool kvc = b[1] >= 78 && b[3] <= 106 && b[0] >= 238;                       // K.V.C.
      bool row1 = b[1] >= 116 && b[3] <= 176 && b[0] >= 136 && bh > 40;          // EENDRACHT
      bool row2 = b[1] >= 184 && b[3] <= 242 && b[0] >= 232 && bh > 40;          // UBBERSEL
      if (row1 && b[0] < 150) firstE = k;
      if (row1 && b[0] >= 150 && b[0] < 200) secondE = k;                         // E met balstreep erdoor
      isText[k] = kvc || (row1 && k != secondE) || row2;
    }
    if (firstE < 0 || secondE < 0) throw new Exception("Letters E niet gevonden");
    int shift = boxes[secondE - 1][0] - boxes[firstE - 1][0];

    var core = new bool[w * h];
    for (int i = 0; i < w * h; i++) if (lab[i] > 0 && isText[lab[i]]) core[i] = true;
    for (int i = 0; i < w * h; i++) if (lab[i] == firstE) { int x = i % w + shift; if (x < w) core[i - i % w + x] = true; }

    // Tekst-alpha: kernpixels + 1 pixel rand (anti-aliasing), tweede E uit de eerste gekopieerd.
    var textA = new byte[w * h];
    var fe = boxes[firstE - 1];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      bool near = false;
      for (int dy = -1; dy <= 1 && !near; dy++) for (int dx = -1; dx <= 1 && !near; dx++) {
        int xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && core[yy * w + xx]) near = true; }
      if (!near) continue;
      int sx = x;
      if (x >= fe[0] + shift - 2 && x <= fe[2] + shift + 2 && y >= fe[1] - 2 && y <= fe[3] + 2) sx = x - shift;
      textA[y * w + x] = a[y * w + sx];
    }

    // Uitsparing rond de tekst (zoals de bal rond de letters wegvalt):
    // per tekstregel een volledige rechthoek, plus een rand rond elke letter.
    const int KO = 7; var knock = new bool[w * h];
    var lines = new Dictionary<int, int[]>();
    for (int k = 1; k <= n; k++) {
      if (!isText[k] && k != secondE) continue;
      var b = boxes[k - 1]; int key = b[1] < 110 ? 0 : (b[1] < 180 ? 1 : 2);
      if (!lines.ContainsKey(key)) lines[key] = new[] { b[0], b[1], b[2], b[3] };
      var L = lines[key]; L[0] = Math.Min(L[0], b[0]); L[1] = Math.Min(L[1], b[1]); L[2] = Math.Max(L[2], b[2]); L[3] = Math.Max(L[3], b[3]);
    }
    foreach (var L in lines.Values)
      for (int y = Math.Max(0, L[1] - 11); y <= Math.Min(h - 1, L[3] + 11); y++) // overlapt, dus geen snippers tussen de regels
        for (int x = Math.Max(0, L[0] - KO); x <= Math.Min(w - 1, L[2] + KO); x++) knock[y * w + x] = true;
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      if (!core[y * w + x]) continue;
      for (int dy = -KO; dy <= KO; dy++) for (int dx = -KO; dx <= KO; dx++) {
        if (dx * dx + dy * dy > KO * KO) continue;
        int xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) knock[yy * w + xx] = true; }
    }

    // ---- Dartbord tekenen (supersampled) ----
    var big = new Bitmap(w * scale, h * scale, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(big)) {
      g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Color.Transparent);
      g.ScaleTransform(scale, scale);
      var white = Brushes.White;
      for (int s = 0; s < 20; s++) {
        float a0 = -90f - 9f + 18f * s;
        if (s % 2 == 0) { Sector(g, white, R_OUTER_BULL, R_TREBLE_IN, a0); Sector(g, white, R_TREBLE_OUT, R_DOUBLE_IN, a0); }
        else { Sector(g, white, R_TREBLE_IN, R_TREBLE_OUT, a0); Sector(g, white, R_DOUBLE_IN, R_DOUBLE_OUT, a0); }
      }
      g.FillEllipse(white, CX - R_OUTER_BULL, CY - R_OUTER_BULL, 2 * R_OUTER_BULL, 2 * R_OUTER_BULL);

      // Tussenruimtes wegknippen
      g.CompositingMode = CompositingMode.SourceCopy;
      using (var gap = new Pen(Color.Transparent, GAP)) {
        foreach (var r in new[] { R_BULL + 1.5f, R_OUTER_BULL, R_TREBLE_IN, R_TREBLE_OUT, R_DOUBLE_IN })
          g.DrawEllipse(gap, CX - r, CY - r, 2 * r, 2 * r);
        for (int s = 0; s < 20; s++) {
          double t = (-90.0 - 9.0 + 18.0 * s) * Math.PI / 180.0;
          g.DrawLine(gap, CX + (float)Math.Cos(t) * R_OUTER_BULL, CY + (float)Math.Sin(t) * R_OUTER_BULL,
                          CX + (float)Math.Cos(t) * (R_DOUBLE_OUT + 2), CY + (float)Math.Sin(t) * (R_DOUBLE_OUT + 2));
        }
      }
      g.CompositingMode = CompositingMode.SourceOver;

      // Lensvormige buitenrand: 10 boogjes met openingen, zoals de rand van de bal.
      for (int k = 0; k < 10; k++) Lens(g, white, -90f + 36f * k + 4f, 28f);
    }
    var board = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(board)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.Clear(Color.Transparent); g.DrawImage(big, 0, 0, w, h);
    }
    var ba = Alpha(board);

    // ---- Samenvoegen ----
    var res = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var d = res.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    var px = new byte[w * h * 4];
    for (int i = 0; i < w * h; i++) {
      byte al = knock[i] ? textA[i] : Math.Max(ba[i], textA[i]);
      px[i * 4] = 255; px[i * 4 + 1] = 255; px[i * 4 + 2] = 255; px[i * 4 + 3] = al;
    }
    for (int y = 0; y < h; y++) System.Runtime.InteropServices.Marshal.Copy(px, y * w * 4, d.Scan0 + y * d.Stride, w * 4);
    res.UnlockBits(d);
    res.Save(dst, ImageFormat.Png);
    return w + "x" + h + ", shift E " + shift;
  }

  static void Sector(Graphics g, Brush b, float r0, float r1, float a0) {
    using (var p = new GraphicsPath()) {
      p.AddArc(CX - r1, CY - r1, 2 * r1, 2 * r1, a0, 18f);
      p.AddArc(CX - r0, CY - r0, 2 * r0, 2 * r0, a0 + 18f, -18f);
      p.CloseFigure(); g.FillPath(b, p);
    }
  }

  static void Lens(Graphics g, Brush b, float start, float span) {
    const int N = 40; var pts = new PointF[2 * N + 2];
    for (int i = 0; i <= N; i++) {
      double t = (double)i / N, ang = (start + span * t) * Math.PI / 180.0;
      float half = (float)(LENS_THICK / 2 * Math.Sin(Math.PI * t));
      pts[i] = new PointF(CX + (float)Math.Cos(ang) * (R_LENS + half), CY + (float)Math.Sin(ang) * (R_LENS + half));
      pts[2 * N + 1 - i] = new PointF(CX + (float)Math.Cos(ang) * (R_LENS - half), CY + (float)Math.Sin(ang) * (R_LENS - half));
    }
    g.FillPolygon(b, pts);
  }
}
"@
[DartLogo]::Build($src, $dst, $Scale)
