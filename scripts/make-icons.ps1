# Maakt het bijgesneden logo en de app-iconen in public\ op basis van assets\logo-darts.png
# (wit logo op transparante achtergrond, gemaakt door scripts\make-logo.ps1).
# Uitvoeren: powershell -File scripts\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$root = Join-Path $PSScriptRoot '..'
$src = (Resolve-Path (Join-Path $root 'assets\logo-darts.png')).Path
$out = Join-Path $root 'public'
New-Item -ItemType Directory -Force $out | Out-Null
$bg = [System.Drawing.ColorTranslator]::FromHtml('#0e1418')

$logo = [System.Drawing.Bitmap]::new($src)

# 1. Randen bepalen (alles met zichtbare pixels).
$minX = $logo.Width; $minY = $logo.Height; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $logo.Height; $y++) {
    for ($x = 0; $x -lt $logo.Width; $x++) {
        if ($logo.GetPixel($x, $y).A -gt 8) {
            if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }
            if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y }
        }
    }
}
$crop = [System.Drawing.Rectangle]::new($minX, $minY, $maxX - $minX + 1, $maxY - $minY + 1)

function New-Canvas([int]$w, [int]$h, $fill) {
    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
    if ($fill) { $g.Clear($fill) } else { $g.Clear([System.Drawing.Color]::Transparent) }
    return @($bmp, $g)
}

# 2. Bijgesneden logo (transparant) voor in de app.
$bmp, $g = New-Canvas $crop.Width $crop.Height $null
$g.DrawImage($logo, [System.Drawing.Rectangle]::new(0, 0, $crop.Width, $crop.Height), $crop, 'Pixel')
$g.Dispose(); $bmp.Save((Join-Path $out 'logo.png'), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()

# 3. Vierkante iconen: logo gecentreerd op donkere achtergrond, binnen de veilige zone (maskable).
function New-Icon([int]$size, [string]$file, [double]$fraction) {
    $bmp, $g = New-Canvas $size $size $bg
    $w = $size * $fraction
    $h = $w * $crop.Height / $crop.Width
    $g.DrawImage($logo, [System.Drawing.RectangleF]::new(($size - $w) / 2, ($size - $h) / 2, $w, $h), $crop, 'Pixel')
    $g.Dispose(); $bmp.Save((Join-Path $out $file), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

New-Icon 192 'icon-192.png' 0.84
New-Icon 512 'icon-512.png' 0.84
New-Icon 512 'icon-maskable-512.png' 0.70
New-Icon 180 'apple-touch-icon.png' 0.84
$logo.Dispose()
Get-ChildItem $out | Select-Object Name, Length
