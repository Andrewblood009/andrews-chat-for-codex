$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$icon = Join-Path $PSScriptRoot 'static\andrewschat.ico'
$bmp = [Drawing.Bitmap]::new(256,256)
$g = [Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.FillEllipse([Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(24,25,40)),2,2,252,252)
$brush = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new(0,0,256,256),[Drawing.Color]::Aquamarine,[Drawing.Color]::MediumPurple,45.0)
$g.DrawEllipse([Drawing.Pen]::new($brush,12),11,11,234,234)
$pen = [Drawing.Pen]::new($brush,21)
$pen.StartCap = $pen.EndCap = 'Round'
$g.DrawLine($pen,69,85,115,128)
$g.DrawLine($pen,115,128,69,171)
$g.DrawLine($pen,136,171,192,171)
$png = [IO.MemoryStream]::new()
$bmp.Save($png,[Drawing.Imaging.ImageFormat]::Png)
$out = [IO.BinaryWriter]::new([IO.File]::Create($icon))
$out.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0))
$out.Write([int]$png.Length)
$out.Write([int]22)
$out.Write($png.ToArray())
$out.Close()
$g.Dispose()
$bmp.Dispose()
$path = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) "Andrew's Chat for Codex.lnk"
if (Test-Path -LiteralPath $path) {throw 'Verknuepfung bereits vorhanden'}
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$link.TargetPath = Join-Path $PSScriptRoot 'start.bat'
$link.WorkingDirectory = $PSScriptRoot
$link.IconLocation = "$icon,0"
$link.WindowStyle = 7
$link.Save()
