Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $root "assets"
New-Item -ItemType Directory -Path $assets -Force | Out-Null

$sizes = @(16, 32, 48, 64, 128, 256)
$tmp = Join-Path $PSScriptRoot ("flux-icon-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null

function New-IconPng {
    param([int]$Size, [string]$Path)

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)

    $radius = [single]($Size * 0.23)
    $d = $radius * 2
    $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
    $gp.AddArc(0, 0, $d, $d, 180, 90)
    $gp.AddArc($Size - $d, 0, $d, $d, 270, 90)
    $gp.AddArc($Size - $d, $Size - $d, $d, $d, 0, 90)
    $gp.AddArc(0, $Size - $d, $d, $d, 90, 90)
    $gp.CloseFigure()

    $rect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
    $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(255, 30, 31, 42),
        [System.Drawing.Color]::FromArgb(255, 5, 5, 8),
        45
    )
    $g.FillPath($grad, $gp)

    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 172, 153, 255))
    $g.ScaleTransform([single]($Size / 44.0), [single]($Size / 44.0))
    foreach ($strip in @(
        @{points=@(7,16,12,8,38,8,33,16)},
        @{points=@(7,27,12,19,31,19,26,27)},
        @{points=@(7,37,7,30,20,30,15,37)}
    )) {
        $poly = New-Object "System.Drawing.PointF[]" 4
        for ($i=0; $i -lt 4; $i++) {
            $poly[$i] = New-Object System.Drawing.PointF([single]($strip.points[2*$i]),[single]($strip.points[2*$i+1]))
        }
        $g.FillPolygon($brush, $poly)
    }
    $brush.Dispose()
    $g.Dispose()
    $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $grad.Dispose()
    $gp.Dispose()
}

$pngFiles = @()
foreach ($size in $sizes) {
    $path = Join-Path $tmp ("icon-$size.png")
    New-IconPng -Size $size -Path $path
    $pngFiles += $path
}

Copy-Item -LiteralPath (Join-Path $tmp "icon-256.png") -Destination (Join-Path $assets "flux.png") -Force

$icoPath = Join-Path $assets "flux.ico"
$stream = [System.IO.File]::Create($icoPath)
$writer = New-Object System.IO.BinaryWriter($stream)
$count = $pngFiles.Count
$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]$count)

$offset = 6 + 16 * $count
$payloads = @()
for ($i = 0; $i -lt $count; $i++) {
    $size = $sizes[$i]
    $bytes = [System.IO.File]::ReadAllBytes($pngFiles[$i])
    $payloads += ,$bytes
    $dim = if ($size -ge 256) { 0 } else { $size }
    $writer.Write([byte]$dim)
    $writer.Write([byte]$dim)
    $writer.Write([byte]0)
    $writer.Write([byte]0)
    $writer.Write([UInt16]1)
    $writer.Write([UInt16]32)
    $writer.Write([UInt32]$bytes.Length)
    $writer.Write([UInt32]$offset)
    $offset += $bytes.Length
}
foreach ($bytes in $payloads) {
    $writer.Write($bytes)
}
$writer.Flush()
$writer.Close()
$stream.Close()

foreach ($png in $pngFiles) { Remove-Item -LiteralPath $png -Force }
Remove-Item -LiteralPath $tmp
Write-Output "icon: $icoPath"
Write-Output "png:  $(Join-Path $assets 'flux.png')"
