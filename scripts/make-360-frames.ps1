# Turns the 360 photo series into web frames: rotated upright, 600x800, no metadata.
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File scripts\make-360-frames.ps1 [-Source images\360-source] [-Target images\360] [-AutoCenter]
# The frames on the site were made with -AutoCenter from the third shoot (16.12).
# The source photos are sorted by file name, which is the order they were taken in.
# Writes frame-1.jpg ... frame-N.jpg. The source folder stays out of the repo.

param(
  [string]$Source = 'images\360-source',
  [string]$Target = 'images\360',
  [int]$Width = 600,
  [int]$Height = 800,
  [long]$Quality = 82,
  # Optional crop of the upright photo, as fractions of its width and height (0 to 1).
  # The same box for every frame, so a fixed camera keeps the stool in place.
  [double]$CropLeft = 0,
  [double]$CropTop = 0,
  [double]$CropWidth = 1,
  [double]$CropHeight = 1,
  # Instead of a fixed box: find the stool (the darkest object) in each photo and frame it
  # at the same size and place. Corrects a camera that moved or zoomed between shots.
  [switch]$AutoCenter,
  # With -AutoCenter: the frame width as a multiple of the seat width.
  [double]$Zoom = 2.4
)

# Finds the seat in an upright photo: the first wide band of dark pixels below the top third.
# The seat is round, so its width is the same from every side: a steady guide for size and place.
# Returns @(seat centre x, seat top, seat width) in pixels of the photo.
function Find-Seat($image) {
  $sw = 300; $sh = 400
  $small = New-Object System.Drawing.Bitmap $sw, $sh, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($small)
  $g.DrawImage($image, 0, 0, $sw, $sh)
  $g.Dispose()
  $rect = New-Object System.Drawing.Rectangle 0, 0, $sw, $sh
  $data = $small.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, $small.PixelFormat)
  $stride = $data.Stride
  $bytes = New-Object byte[] ($stride * $sh)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $small.UnlockBits($data)
  $small.Dispose()

  $x0 = [int]($sw * 0.08); $x1 = [int]($sw * 0.92)
  $minWidth = [int]($sw * 0.12)
  for ($y = [int]($sh * 0.3); $y -lt $sh; $y++) {
    $left = -1; $right = -1; $count = 0
    for ($x = $x0; $x -lt $x1; $x++) {
      $i = $y * $stride + $x * 3
      if ((0.114 * $bytes[$i] + 0.587 * $bytes[$i + 1] + 0.299 * $bytes[$i + 2]) -lt 60) {
        if ($left -lt 0) { $left = $x }
        $right = $x; $count++
      }
    }
    # A seat row: mostly dark between its ends, and wide enough.
    if ($count -ge $minWidth -and $count -ge 0.8 * ($right - $left + 1)) {
      # Measure a few rows lower, where the cushion is widest.
      $rows = @()
      for ($k = 2; $k -le 6; $k++) {
        $yy = $y + $k; $l = -1; $r = -1
        for ($x = $x0; $x -lt $x1; $x++) {
          $i = $yy * $stride + $x * 3
          if ((0.114 * $bytes[$i] + 0.587 * $bytes[$i + 1] + 0.299 * $bytes[$i + 2]) -lt 60) {
            if ($l -lt 0) { $l = $x }
            $r = $x
          }
        }
        $rows += , @($l, $r)
      }
      $widths = $rows | ForEach-Object { $_[1] - $_[0] + 1 } | Sort-Object
      $best = $rows | Sort-Object { $_[1] - $_[0] } | Select-Object -Index 2
      $fx = $image.Width / $sw; $fy = $image.Height / $sh
      $centreX = ($best[0] + $best[1] + 1) / 2 * $fx
      $seatTop = $y * $fy
      $seatWidth = $widths[2] * $fx
      return @($centreX, $seatTop, $seatWidth)
    }
  }
  throw 'No seat found'
}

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

    # The part of the photo to use: the crop box, in pixels.
    $srcX = [int]($image.Width * $CropLeft)
    $srcY = [int]($image.Height * $CropTop)
    $srcW = [int]($image.Width * $CropWidth)
    $srcH = [int]($image.Height * $CropHeight)

    if ($AutoCenter) {
      # A box Zoom times the seat width, in the frame's shape, centred on the seat,
      # with the seat top at the same height in every frame.
      $cx, $seatTop, $seatW = Find-Seat $image
      $srcW = [int]($seatW * $Zoom)
      $srcH = [int]($srcW * $Height / $Width)
      $srcX = [int]($cx - $srcW / 2)
      $srcY = [int]($seatTop - $srcH * 0.17)
      # Keep the box inside the photo.
      $srcW = [Math]::Min($srcW, $image.Width); $srcH = [Math]::Min($srcH, $image.Height)
      $srcX = [Math]::Max(0, [Math]::Min($srcX, $image.Width - $srcW))
      $srcY = [Math]::Max(0, [Math]::Min($srcY, $image.Height - $srcH))
    }

    # Cover the target frame with that part: scale to fill, then crop the centre.
    $scale = [Math]::Max($Width / $srcW, $Height / $srcH)
    $drawWidth = [int][Math]::Ceiling($srcW * $scale)
    $drawHeight = [int][Math]::Ceiling($srcH * $scale)
    $x = [int](($Width - $drawWidth) / 2)
    $y = [int](($Height - $drawHeight) / 2)

    # A new bitmap carries none of the source metadata: no EXIF, no GPS, no camera details.
    $frame = New-Object System.Drawing.Bitmap $Width, $Height
    $graphics = [System.Drawing.Graphics]::FromImage($frame)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $dest = New-Object System.Drawing.Rectangle $x, $y, $drawWidth, $drawHeight
    $graphics.DrawImage($image, $dest, $srcX, $srcY, $srcW, $srcH, [System.Drawing.GraphicsUnit]::Pixel)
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
