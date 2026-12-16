# Turns the 360 photo series into web frames: rotated upright, 600x800, no metadata.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File scripts\make-360-frames.ps1 [-Source images\360-source] [-Target images\360]
# The source photos are sorted by file name, which is the order they were taken in.
# Writes frame-1.jpg ... frame-N.jpg. The source folder stays out of the repo.

param(
  [string]$Source = 'images\360-source',
  [string]$Target = 'images\360',
  [int]$Width = 600,
  [int]$Height = 800,
  [long]$Quality = 82
)

Add-Type -AssemblyName System.Drawing

$photos = Get-ChildItem $Source -File | Where-Object { $_.Extension -match '^\.jpe?g$' } | Sort-Object Name
if ($photos.Count -eq 0) { throw "No .jpg photos in $Source" }
New-Item -ItemType Directory -Force $Target | Out-Null

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), $Quality

# EXIF orientation -> the rotation that shows the photo upright.
$rotations = @{
  3 = [System.Drawing.RotateFlipType]::Rotate180FlipNone
  6 = [System.Drawing.RotateFlipType]::Rotate90FlipNone
  8 = [System.Drawing.RotateFlipType]::Rotate270FlipNone
}

$index = 0
foreach ($photo in $photos) {
  $index++
  $image = [System.Drawing.Image]::FromFile($photo.FullName)
  try {
    if ($image.PropertyIdList -contains 0x0112) {
      $orientation = [int]$image.GetPropertyItem(0x0112).Value[0]
      if ($rotations.ContainsKey($orientation)) { $image.RotateFlip($rotations[$orientation]) }
    }

    # Cover the target frame: scale to fill, then crop the centre.
    $scale = [Math]::Max($Width / $image.Width, $Height / $image.Height)
    $drawWidth = [int][Math]::Ceiling($image.Width * $scale)
    $drawHeight = [int][Math]::Ceiling($image.Height * $scale)
    $x = [int](($Width - $drawWidth) / 2)
    $y = [int](($Height - $drawHeight) / 2)

    # A new bitmap carries none of the source metadata: no EXIF, no GPS, no camera details.
    $frame = New-Object System.Drawing.Bitmap $Width, $Height
    $graphics = [System.Drawing.Graphics]::FromImage($frame)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.DrawImage($image, $x, $y, $drawWidth, $drawHeight)
    $graphics.Dispose()

    $out = Join-Path $Target "frame-$index.jpg"
    $frame.Save($out, $jpeg, $params)
    $frame.Dispose()
    "{0} -> frame-{1}.jpg" -f $photo.Name, $index
  }
  finally {
    $image.Dispose()
  }
}
"$index frames in $Target"
