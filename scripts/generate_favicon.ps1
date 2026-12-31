Add-Type -AssemblyName System.Drawing

$bmp = [System.Drawing.Bitmap]::new(64, 64)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

$rect = [System.Drawing.Rectangle]::new(0, 0, 64, 64)
$c1 = [System.Drawing.Color]::FromArgb(79, 70, 229)
$c2 = [System.Drawing.Color]::FromArgb(99, 102, 241)
$mode = [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
$brush = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect, $c1, $c2, $mode)

# Fill perfect circle
$g.FillEllipse($brush, 2, 2, 60, 60)

# Inner circular accent ring
$ringPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(60, 255, 255, 255), [float]1.5)
$g.DrawEllipse($ringPen, 3.5, 3.5, 57, 57)

# Monogram "HR"
$font = [System.Drawing.Font]::new('Arial', [float]25, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$textBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
$sf = [System.Drawing.StringFormat]::new()
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center
$rectF = [System.Drawing.RectangleF]::new(0, 0, 64, 64)
$g.DrawString('HR', $font, $textBrush, $rectF, $sf)

# Accent dot
$dotBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(56, 189, 248))
$g.FillEllipse($dotBrush, 43, 43, 7, 7)

# Save PNG
$bmp.Save('C:\HRMS\public\favicon.png', [System.Drawing.Imaging.ImageFormat]::Png)

# Save ICO
$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$fs = [System.IO.File]::OpenWrite('C:\HRMS\public\favicon.ico')
$icon.Save($fs)
$fs.Close()

$bmp.Dispose()
$g.Dispose()
Write-Host "Circular favicons generated successfully!"
