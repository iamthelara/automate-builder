#Requires -Version 7.0
[CmdletBinding()]
param([string]$Flow)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'The desktop viewer requires Windows. Use npm run view on other platforms.' }
if ([Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
    $launch = @('-NoProfile','-ExecutionPolicy','Bypass','-STA','-File',$PSCommandPath)
    if ($Flow) { $launch += @('-Flow',$Flow) }
    & pwsh @launch
    exit $LASTEXITCODE
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$root = Split-Path $PSScriptRoot -Parent
$tsx = Join-Path $root 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsx)) { throw 'Run npm.cmd ci in the repository first.' }
$script:data = $null
$script:byId = @{}
$script:rects = @{}
$script:zoom = 1.0
$script:panX = 0.0
$script:panY = 0.0
$script:bounds = [Drawing.RectangleF]::Empty
$script:drag = $false
$script:moved = $false
$script:lastMouse = [Drawing.Point]::Empty
$script:downMouse = [Drawing.Point]::Empty
$script:fitMode = $true
$script:dark = $false
$script:iconCollection = $null
$iconPath = Join-Path $root 'assets\AutomateIcons.ttf'
if (Test-Path -LiteralPath $iconPath) {
    try { $script:iconCollection = [Drawing.Text.PrivateFontCollection]::new(); $script:iconCollection.AddFontFile($iconPath) }
    catch { if ($script:iconCollection) { $script:iconCollection.Dispose() }; $script:iconCollection = $null }
}
$script:selected = ''
$form = [Windows.Forms.Form]::new()
$form.Text = 'Automate Builder — Local FLO Viewer'
$form.Width = 1200; $form.Height = 850
$form.StartPosition = 'CenterScreen'
$bar = [Windows.Forms.FlowLayoutPanel]::new()
$bar.Dock = 'Top'; $bar.Height = 42; $bar.WrapContents = $false
$open = [Windows.Forms.Button]::new(); $open.Text = 'Open FLO'; $open.AutoSize = $true
$search = [Windows.Forms.TextBox]::new(); $search.Width = 300; $search.PlaceholderText = 'Search ID, block, arguments'
$minus = [Windows.Forms.Button]::new(); $minus.Text = '-'; $minus.Width = 40
$plus = [Windows.Forms.Button]::new(); $plus.Text = '+'; $plus.Width = 40
$fit = [Windows.Forms.Button]::new(); $fit.Text = 'Fit'; $fit.Width = 55
$export = [Windows.Forms.Button]::new(); $export.Text = 'Export JSON'; $export.AutoSize = $true
$status = [Windows.Forms.Label]::new(); $status.AutoSize = $true; $status.Padding = [Windows.Forms.Padding]::new(6,8,0,0)
$reset = [Windows.Forms.Button]::new(); $reset.Text = '100%'; $reset.AutoSize = $true
$theme = [Windows.Forms.Button]::new(); $theme.Text = 'Dark'; $theme.AutoSize = $true
$bar.Controls.AddRange(@($open,$search,$minus,$plus,$fit,$reset,$theme,$export,$status))
$split = [Windows.Forms.SplitContainer]::new(); $split.Dock = 'Fill'; $split.Width = 1160; $split.SplitterDistance = 370
$left = [Windows.Forms.SplitContainer]::new(); $left.Dock = 'Fill'; $left.Orientation = 'Horizontal'; $left.Height = 750; $left.SplitterDistance = 390
$list = [Windows.Forms.ListView]::new(); $list.Dock = 'Fill'; $list.View = 'Details'; $list.FullRowSelect = $true; $list.MultiSelect = $false; $list.HideSelection = $false
[void]$list.Columns.Add('ID',70); [void]$list.Columns.Add('Block',270)
$detail = [Windows.Forms.TextBox]::new(); $detail.Dock = 'Fill'; $detail.Multiline = $true; $detail.ReadOnly = $true; $detail.ScrollBars = 'Both'; $detail.WordWrap = $false; $detail.Font = [Drawing.Font]::new('Consolas',10)
$left.Panel1.Controls.Add($list); $left.Panel2.Controls.Add($detail); $split.Panel1.Controls.Add($left)
$scroll = [Windows.Forms.Panel]::new(); $scroll.Dock = 'Fill'; $scroll.AutoScroll = $false
$canvas = [Windows.Forms.Panel]::new(); $canvas.BackColor = [Drawing.Color]::FromArgb(250,249,251); $canvas.Dock = 'Fill'; $canvas.TabStop = $true
$prop = [Windows.Forms.Control].GetProperty('DoubleBuffered',[Reflection.BindingFlags]'Instance,NonPublic'); $prop.SetValue($canvas,$true)
$scroll.Controls.Add($canvas); $split.Panel2.Controls.Add($scroll); $form.Controls.Add($split); $form.Controls.Add($bar)
function Refresh-List {
    $list.BeginUpdate()
    try {
        $list.Items.Clear()
        if ($null -eq $script:data) { return }
        $q = $search.Text
        foreach ($b in $script:data.blocks) {
            $hay = "$($b.id) $($b.title) $($b.type) $($b.description) $($b.args | ConvertTo-Json -Compress -Depth 20)"
            if ($q -and $hay.IndexOf($q,[StringComparison]::OrdinalIgnoreCase) -lt 0) { continue }
            $item = [Windows.Forms.ListViewItem]::new([string]$b.id)
            [void]$item.SubItems.Add([string]($b.title ?? $b.type)); $item.Tag = [string]$b.id
            [void]$list.Items.Add($item)
        }
    } finally { $list.EndUpdate() }
}
function Update-Status {
    if ($script:data) { $status.Text = "$($script:data.blocks.Count) blocks | $($script:data.connections.Count) edges | v$($script:data.version) | $([Math]::Round($script:zoom*100,1))%" }
}
function Layout-Graph {
    $script:rects = @{}
    if (!$script:data -or !$script:data.blocks.Count) { $script:bounds = [Drawing.RectangleF]::Empty; return }
    $minX = [double]::PositiveInfinity; $minY = $minX
    $maxX = [double]::NegativeInfinity; $maxY = $maxX
    foreach ($b in $script:data.blocks) {
        $x = [single]([double]$b.x*24); $y = [single]([double]$b.y*24)
        $script:rects[[string]$b.id] = [Drawing.RectangleF]::new($x,$y,96,72)
        $minX = [Math]::Min($minX,$x-12); $minY = [Math]::Min($minY,$y-12)
        $maxX = [Math]::Max($maxX,$x+108); $maxY = [Math]::Max($maxY,$y+84)
    }
    foreach ($route in $script:data.routes) { foreach ($p in $route.points) {
        $minX = [Math]::Min($minX,[double]$p.x-12); $minY = [Math]::Min($minY,[double]$p.y-12)
        $maxX = [Math]::Max($maxX,[double]$p.x+12); $maxY = [Math]::Max($maxY,[double]$p.y+12)
    }}
    $script:bounds = [Drawing.RectangleF]::FromLTRB($minX,$minY,$maxX,$maxY)
}
function Fit-Graph {
    if (!$script:data -or $script:bounds.IsEmpty) { return }
    $w = [Math]::Max(1,$canvas.ClientSize.Width-32)
    $h = [Math]::Max(1,$canvas.ClientSize.Height-32)
    $b = $script:bounds
    $script:zoom = [Math]::Min(3.0,[Math]::Min($w/$b.Width,$h/$b.Height))
    $script:panX = ($canvas.ClientSize.Width-$b.Width*$script:zoom)/2-$b.X*$script:zoom
    $script:panY = ($canvas.ClientSize.Height-$b.Height*$script:zoom)/2-$b.Y*$script:zoom
    $script:fitMode = $true
    Update-Status; $canvas.Invalidate()
}
function Zoom-At([double]$newZoom,[double]$x,[double]$y) {
    $newZoom = [Math]::Max([Math]::Min(0.005,$script:zoom),[Math]::Min(5.0,$newZoom))
    $wx = ($x-$script:panX)/$script:zoom; $wy = ($y-$script:panY)/$script:zoom
    $script:zoom = $newZoom
    $script:panX = $x-$wx*$newZoom; $script:panY = $y-$wy*$newZoom
    $script:fitMode = $false
    Update-Status; $canvas.Invalidate()
}
function Center-Block([string]$id) {
    if (!$script:rects.ContainsKey($id)) { return }
    $r = $script:rects[$id]
    $script:zoom = [Math]::Max(1.0,$script:zoom)
    $script:panX = $canvas.ClientSize.Width/2-($r.X+$r.Width/2)*$script:zoom
    $script:panY = $canvas.ClientSize.Height/2-($r.Y+$r.Height/2)*$script:zoom
    $script:fitMode = $false
    Update-Status; $canvas.Invalidate()
}
function Show-Block([string]$id) {
    if (!$script:byId.ContainsKey($id)) { return }
    $script:selected = $id
    $b = $script:byId[$id]
    $findings = @($script:data.findings | Where-Object { [string]$_.blockId -eq $id })
    $detail.Text = ($b | ConvertTo-Json -Depth 30) + [Environment]::NewLine + [Environment]::NewLine + 'Lint findings:' + [Environment]::NewLine + ($findings | ConvertTo-Json -Depth 20)
    $canvas.Invalidate()
}
function Load-Flow([string]$path) {
    $form.UseWaitCursor = $true
    try {
        $temp = Join-Path ([IO.Path]::GetTempPath()) ("flo-view-" + [Guid]::NewGuid().ToString('N') + '.json')
        try {
            & node $tsx (Join-Path $root 'tools\view-flow.ts') $path $temp
            if ($LASTEXITCODE -ne 0) { throw 'Unable to decode this FLO. Check the console for details.' }
            $decoded = Get-Content -LiteralPath $temp -Raw -Encoding utf8 | ConvertFrom-Json -Depth 100
        } finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force } }
        $script:data = $decoded; $script:byId = @{}; $script:selected = ''
        foreach ($b in $decoded.blocks) { $script:byId[[string]$b.id] = $b }
        $script:zoom = 1.0; $detail.Clear(); $search.Clear()
        Refresh-List; Layout-Graph; Fit-Graph
        $form.Text = 'Automate Builder — ' + [IO.Path]::GetFileName($path)
    } catch { [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Open failed') }
    finally { $form.UseWaitCursor = $false }
}
function Draw-Port($g,[double]$x,[double]$y,[string]$label,[string]$color,$font,$format) {
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
    try {
        $r = [Drawing.RectangleF]::new($x-10,$y-10,20,20)
        $g.FillEllipse($brush,$r)
        if ($script:zoom -ge 0.65) { $g.DrawString($label,$font,[Drawing.Brushes]::White,$r,$format) }
    } finally { $brush.Dispose() }
}
function Rounded-Card([Drawing.RectangleF]$r,[single]$radius) {
    $p = [Drawing.Drawing2D.GraphicsPath]::new()
    $d = $radius*2
    $p.AddArc($r.X,$r.Y,$d,$d,180,90); $p.AddArc($r.Right-$d,$r.Y,$d,$d,270,90)
    $p.AddArc($r.Right-$d,$r.Bottom-$d,$d,$d,0,90); $p.AddArc($r.X,$r.Bottom-$d,$d,$d,90,90); $p.CloseFigure()
    return $p
}
function Draw-Lane($g,$pen,$points) {
    if ($points.Count -lt 2) { return }
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    try {
        $last = [Drawing.PointF]::new($points[0].x,$points[0].y)
        for ($i=1;$i -lt $points.Count-1;$i++) {
            $a=$points[$i-1]; $b=$points[$i]; $c=$points[$i+1]
            $len1=[Math]::Abs($b.x-$a.x)+[Math]::Abs($b.y-$a.y)
            $len2=[Math]::Abs($c.x-$b.x)+[Math]::Abs($c.y-$b.y)
            if ($len1 -eq 0 -or $len2 -eq 0) { continue }
            $r=[Math]::Min(9.0,[Math]::Min($len1/2,$len2/2))
            $p1=[Drawing.PointF]::new($b.x+($a.x-$b.x)*$r/$len1,$b.y+($a.y-$b.y)*$r/$len1)
            $p2=[Drawing.PointF]::new($b.x+($c.x-$b.x)*$r/$len2,$b.y+($c.y-$b.y)*$r/$len2)
            $k=0.55228475
            $h1=[Drawing.PointF]::new($p1.X+($b.x-$p1.X)*$k,$p1.Y+($b.y-$p1.Y)*$k)
            $h2=[Drawing.PointF]::new($p2.X+($b.x-$p2.X)*$k,$p2.Y+($b.y-$p2.Y)*$k)
            $path.AddLine($last,$p1); $path.AddBezier($p1,$h1,$h2,$p2); $last=$p2
        }
        $end=$points[$points.Count-1]; $path.AddLine($last,[Drawing.PointF]::new($end.x,$end.y))
        $g.DrawPath($pen,$path)
    } finally { $path.Dispose() }
}
function Block-Symbol([string]$type) {
    switch -Regex ($type) {
        '^FlowBeginning
    param($sender,$e)
    if (!$script:data) { return }
    $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $z = $script:zoom
    $g.TranslateTransform([single]$script:panX,[single]$script:panY)
    $g.ScaleTransform([single]$z,[single]$z)
    $leftX = -$script:panX/$z; $topY = -$script:panY/$z
    $rightX = ($canvas.ClientSize.Width-$script:panX)/$z; $bottomY = ($canvas.ClientSize.Height-$script:panY)/$z
    $font = [Drawing.Font]::new('Segoe UI',11,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $bold = [Drawing.Font]::new('Segoe UI Symbol',23,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
    $small = [Drawing.Font]::new('Segoe UI',9,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $format = [Drawing.StringFormat]::new(); $format.Trimming = 'EllipsisCharacter'; $format.Alignment = 'Center'; $format.LineAlignment = 'Center'
    $fill = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#343434'}else{'#E9E9E9'})))
    $ink = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#F1F1F1'}else{'#252525'})))
    $muted = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#AAAAAA'}else{'#888888'})))
    $dots = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#494949'}else{'#DDDDDD'})))
    $iconFont = $null
    if($script:iconCollection -and $script:iconCollection.Families.Count){ $iconFont=[Drawing.Font]::new($script:iconCollection.Families[0],23,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel) }
    try {
        if ($z -ge 0.55) {
            for ($x=[Math]::Floor($leftX/16)*16; $x -le $rightX; $x+=16) {
                for ($y=[Math]::Floor($topY/16)*16; $y -le $bottomY; $y+=16) { $g.FillEllipse($dots,[single]($x-0.7),[single]($y-0.7),[single]1.4,[single]1.4) }
            }
        }
        foreach ($c in $script:data.routes) {
            if ($c.points.Count -lt 2) { continue }
            $selectedEdge = $script:selected -and ($c.from -eq $script:selected -or $c.to -eq $script:selected)
            $base = [Drawing.ColorTranslator]::FromHtml($c.color)
            $alpha = if ($script:selected -and !$selectedEdge) { 60 } elseif($selectedEdge){235}else{155}
            $width = if ($selectedEdge) { 2.5 } else { 1.6 }
            $pen = [Drawing.Pen]::new([Drawing.Color]::FromArgb($alpha,$base),[single][Math]::Max($width,0.55/$z))
            $pen.StartCap='Round';$pen.EndCap='Round';$pen.LineJoin='Round'
            try { Draw-Lane $g $pen $c.points } finally { $pen.Dispose() }
        }
        foreach ($b in $script:data.blocks) {
            $r = $script:rects[[string]$b.id]
            if ($r.Right+16 -lt $leftX -or $r.Left-16 -gt $rightX -or $r.Bottom+16 -lt $topY -or $r.Top-16 -gt $bottomY) { continue }
            $brush = if ([string]$b.id -eq $script:selected) { [Drawing.Brushes]::LightSkyBlue } else { $fill }
            $card = Rounded-Card $r 6
            try { $g.FillPath($brush,$card) } finally { $card.Dispose() }
            if ($z -ge 0.38) {
                $g.DrawString([string]$b.id,$small,$muted,$r.X+4,$r.Y+4)
                $title = [string]($b.title ?? $b.type)
                $symbol = Block-Symbol ([string]$b.type)
                $symbolFont = $bold
                if ($iconFont -and $b.iconCode) { $symbol=[string][char][int]$b.iconCode; $symbolFont=$iconFont }
                $g.DrawString($symbol,$symbolFont,$ink,[Drawing.RectangleF]::new($r.X+21,$r.Y+6,54,27),$format)
                $caption = [string]($b.description ?? $title)
                $g.DrawString($caption,$font,$ink,[Drawing.RectangleF]::new($r.X+5,$r.Y+31,86,34),$format)
            }
            if ($z -ge 0.25) {
                if ($b.inputPort) { Draw-Port $g ($r.X+48) $r.Y 'IN' '#218AE6' $small $format }
                foreach ($p in $b.ports) {
                    if ($p.side -eq 'right') { Draw-Port $g $r.Right ($r.Y+36) $p.label $p.color $small $format }
                    else { Draw-Port $g ($r.X+48) $r.Bottom $p.label $p.color $small $format }
                }
            }
        }
    } finally { if($iconFont){$iconFont.Dispose()}; $dots.Dispose(); $muted.Dispose(); $ink.Dispose(); $fill.Dispose(); $format.Dispose(); $small.Dispose(); $bold.Dispose(); $font.Dispose() }
})
$canvas.add_MouseDown({
    param($sender,$e)
    $canvas.Focus()
    $script:drag = $true; $script:moved = $false; $script:lastMouse = $e.Location; $script:downMouse = $e.Location; $canvas.Capture = $true
})
$canvas.add_MouseMove({
    param($sender,$e)
    if (!$script:drag) { return }
    if ([Math]::Abs($e.X-$script:downMouse.X)+[Math]::Abs($e.Y-$script:downMouse.Y) -gt 3) { $script:moved = $true }
    if ($script:moved) {
        $script:panX += $e.X-$script:lastMouse.X; $script:panY += $e.Y-$script:lastMouse.Y
        $script:fitMode = $false; $canvas.Invalidate()
    }
    $script:lastMouse = $e.Location
})
$canvas.add_MouseUp({
    param($sender,$e)
    $script:drag = $false; $canvas.Capture = $false
    if ($script:moved) { return }
    $x = [single](($e.X-$script:panX)/$script:zoom); $y = [single](($e.Y-$script:panY)/$script:zoom)
    foreach ($id in $script:rects.Keys) { if ($script:rects[$id].Contains($x,$y)) { Show-Block $id; break } }
})
$canvas.add_MouseWheel({param($sender,$e) Zoom-At ($script:zoom*[Math]::Pow(1.2,$e.Delta/120.0)) $e.X $e.Y})
$canvas.add_Resize({if($script:fitMode){Fit-Graph}else{$canvas.Invalidate()}})
$list.add_SelectedIndexChanged({ if($list.SelectedItems.Count){ $id = [string]$list.SelectedItems[0].Tag; Show-Block $id; Center-Block $id } })
$search.add_TextChanged({Refresh-List})
$open.add_Click({
    $d = [Windows.Forms.OpenFileDialog]::new(); $d.Filter = 'Automate FLO (*.flo)|*.flo'; $d.Multiselect = $false
    try { if ($d.ShowDialog($form) -eq 'OK') { Load-Flow $d.FileName } } finally { $d.Dispose() }
})
$plus.add_Click({Zoom-At ($script:zoom*1.25) ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$minus.add_Click({Zoom-At ($script:zoom/1.25) ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$fit.add_Click({Fit-Graph})
$theme.add_Click({
    $script:dark = !$script:dark
    $canvas.BackColor = [Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#141414'}else{'#FAF9FB'}))
    $theme.Text = if($script:dark){'Light'}else{'Dark'}
    $canvas.Invalidate()
})
$reset.add_Click({Zoom-At 1.0 ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$export.add_Click({
    if(!$script:data){return}
    $d=[Windows.Forms.SaveFileDialog]::new(); $d.Filter='JSON (*.json)|*.json'; $d.DefaultExt='json'; $d.AddExtension=$true
    try {if($d.ShowDialog($form) -eq 'OK'){ $script:data | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $d.FileName -Encoding utf8 }} finally {$d.Dispose()}
})
if ($Flow) { $form.add_Shown({Load-Flow $Flow}) }
[void]$form.ShowDialog()
$form.Dispose()
if($script:iconCollection){$script:iconCollection.Dispose()}
 { return '⚙' }
        '^Notification' { return '♢' }
        '^Dialog' { return '☑' }
        '^Expression' { return '?' }
        '^(Variable|Atomic|Dictionary|Array)' { return 'ƒ' }
        '^Delay' { return '◷' }
        '^(Sound|Audio|Speak)' { return '♫' }
        '^File' { return '▤' }
        '^ForEach' { return '↻' }
        '^Fork' { return '⑂' }
        '^FailureCatch' { return '!' }
        '^Location' { return '◎' }
        '^FlowStop' { return '■' }
        default { return '◆' }
    }
}
$canvas.add_Paint({
    param($sender,$e)
    if (!$script:data) { return }
    $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $z = $script:zoom
    $g.TranslateTransform([single]$script:panX,[single]$script:panY)
    $g.ScaleTransform([single]$z,[single]$z)
    $leftX = -$script:panX/$z; $topY = -$script:panY/$z
    $rightX = ($canvas.ClientSize.Width-$script:panX)/$z; $bottomY = ($canvas.ClientSize.Height-$script:panY)/$z
    $font = [Drawing.Font]::new('Segoe UI',9,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $bold = [Drawing.Font]::new('Segoe UI',12,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
    $small = [Drawing.Font]::new('Segoe UI',8,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
    $format = [Drawing.StringFormat]::new(); $format.Trimming = 'EllipsisCharacter'; $format.Alignment = 'Center'; $format.LineAlignment = 'Center'
    $fill = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#EFEBEF'))
    $ink = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#211C21'))
    $outline = [Drawing.Pen]::new([Drawing.Color]::FromArgb(145,139,145),1.1)
    $gridPen = [Drawing.Pen]::new([Drawing.Color]::FromArgb(226,224,228),[single](0.6/$z))
    try {
        if ($z -ge 0.55) {
            for ($x=[Math]::Floor($leftX/24)*24; $x -le $rightX; $x+=24) { $g.DrawLine($gridPen,[single]$x,[single]$topY,[single]$x,[single]$bottomY) }
            for ($y=[Math]::Floor($topY/24)*24; $y -le $bottomY; $y+=24) { $g.DrawLine($gridPen,[single]$leftX,[single]$y,[single]$rightX,[single]$y) }
        }
        foreach ($c in $script:data.connections) {
            $a = $script:rects[[string]$c.from]; $b = $script:rects[[string]$c.to]
            if ($null -eq $a -or $null -eq $b) { continue }
            $src = $script:byId[[string]$c.from]
            $port = @($src.ports | Where-Object { $_.field -eq $c.port }) | Select-Object -First 1
            $color = if ($port) { $port.color } else { '#218AE6' }
            $side = if ($port) { $port.side } else { 'bottom' }
            $ax = [single]($a.X+$a.Width/2); $ay = [single]$a.Bottom
            if ($side -eq 'right') { $ax = [single]$a.Right; $ay = [single]($a.Y+$a.Height/2) }
            $bx = [single]($b.X+$b.Width/2); $by = [single]$b.Top
            $bend = [single][Math]::Max(24,[Math]::Min(180,[Math]::Max([Math]::Abs($bx-$ax),[Math]::Abs($by-$ay))*0.45))
            $cx = $ax; $cy = [single]($ay+$bend)
            if ($side -eq 'right') { $cx = [single]($ax+$bend); $cy = $ay }
            $dy = [single]($by-$bend)
            if ([Math]::Max([Math]::Max($ax,$cx),$bx) -lt $leftX -or [Math]::Min([Math]::Min($ax,$cx),$bx) -gt $rightX -or [Math]::Max([Math]::Max($ay,$cy),$by) -lt $topY -or [Math]::Min([Math]::Min($ay,$dy),$by) -gt $bottomY) { continue }
            $selectedEdge = $script:selected -and ($c.from -eq $script:selected -or $c.to -eq $script:selected)
            $base = [Drawing.ColorTranslator]::FromHtml($color)
            $alpha = if ($script:selected -and !$selectedEdge) { 65 } else { 210 }
            $width = if ($selectedEdge) { 3.0 } else { 1.5 }
            $pen = [Drawing.Pen]::new([Drawing.Color]::FromArgb($alpha,$base),[single][Math]::Max($width,0.65/$z))
            try { $g.DrawBezier($pen,$ax,$ay,$cx,$cy,$bx,$dy,$bx,$by) } finally { $pen.Dispose() }
        }
        foreach ($b in $script:data.blocks) {
            $r = $script:rects[[string]$b.id]
            if ($r.Right+16 -lt $leftX -or $r.Left-16 -gt $rightX -or $r.Bottom+16 -lt $topY -or $r.Top-16 -gt $bottomY) { continue }
            $brush = if ([string]$b.id -eq $script:selected) { [Drawing.Brushes]::LightSkyBlue } else { $fill }
            $g.FillRectangle($brush,$r)
            $g.DrawRectangle($outline,$r.X,$r.Y,$r.Width,$r.Height)
            if ($z -ge 0.38) {
                $g.DrawString([string]$b.id,$small,$ink,$r.X+4,$r.Y+4)
                $title = [string]($b.title ?? $b.type)
                $initials = (($title -split '\s+' | Select-Object -First 2 | ForEach-Object { if($_.Length){ $_.Substring(0,1) } }) -join '').ToUpperInvariant()
                $g.DrawString($initials,$bold,$ink,[Drawing.RectangleF]::new($r.X+21,$r.Y+8,54,22),$format)
                $caption = [string]($b.description ?? $title)
                $g.DrawString($caption,$font,$ink,[Drawing.RectangleF]::new($r.X+5,$r.Y+31,86,34),$format)
            }
            if ($z -ge 0.25) {
                if ($b.inputPort) { Draw-Port $g ($r.X+48) $r.Y 'IN' '#218AE6' $small $format }
                foreach ($p in $b.ports) {
                    if ($p.side -eq 'right') { Draw-Port $g $r.Right ($r.Y+36) $p.label $p.color $small $format }
                    else { Draw-Port $g ($r.X+48) $r.Bottom $p.label $p.color $small $format }
                }
            }
        }
    } finally { $gridPen.Dispose(); $outline.Dispose(); $ink.Dispose(); $fill.Dispose(); $format.Dispose(); $small.Dispose(); $bold.Dispose(); $font.Dispose() }
})
$canvas.add_MouseDown({
    param($sender,$e)
    $canvas.Focus()
    $script:drag = $true; $script:moved = $false; $script:lastMouse = $e.Location; $script:downMouse = $e.Location; $canvas.Capture = $true
})
$canvas.add_MouseMove({
    param($sender,$e)
    if (!$script:drag) { return }
    if ([Math]::Abs($e.X-$script:downMouse.X)+[Math]::Abs($e.Y-$script:downMouse.Y) -gt 3) { $script:moved = $true }
    if ($script:moved) {
        $script:panX += $e.X-$script:lastMouse.X; $script:panY += $e.Y-$script:lastMouse.Y
        $script:fitMode = $false; $canvas.Invalidate()
    }
    $script:lastMouse = $e.Location
})
$canvas.add_MouseUp({
    param($sender,$e)
    $script:drag = $false; $canvas.Capture = $false
    if ($script:moved) { return }
    $x = [single](($e.X-$script:panX)/$script:zoom); $y = [single](($e.Y-$script:panY)/$script:zoom)
    foreach ($id in $script:rects.Keys) { if ($script:rects[$id].Contains($x,$y)) { Show-Block $id; break } }
})
$canvas.add_MouseWheel({param($sender,$e) Zoom-At ($script:zoom*[Math]::Pow(1.2,$e.Delta/120.0)) $e.X $e.Y})
$canvas.add_Resize({if($script:fitMode){Fit-Graph}else{$canvas.Invalidate()}})
$list.add_SelectedIndexChanged({ if($list.SelectedItems.Count){ $id = [string]$list.SelectedItems[0].Tag; Show-Block $id; Center-Block $id } })
$search.add_TextChanged({Refresh-List})
$open.add_Click({
    $d = [Windows.Forms.OpenFileDialog]::new(); $d.Filter = 'Automate FLO (*.flo)|*.flo'; $d.Multiselect = $false
    try { if ($d.ShowDialog($form) -eq 'OK') { Load-Flow $d.FileName } } finally { $d.Dispose() }
})
$plus.add_Click({Zoom-At ($script:zoom*1.25) ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$minus.add_Click({Zoom-At ($script:zoom/1.25) ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$fit.add_Click({Fit-Graph})
$reset.add_Click({Zoom-At 1.0 ($canvas.ClientSize.Width/2) ($canvas.ClientSize.Height/2)})
$export.add_Click({
    if(!$script:data){return}
    $d=[Windows.Forms.SaveFileDialog]::new(); $d.Filter='JSON (*.json)|*.json'; $d.DefaultExt='json'; $d.AddExtension=$true
    try {if($d.ShowDialog($form) -eq 'OK'){ $script:data | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $d.FileName -Encoding utf8 }} finally {$d.Dispose()}
})
if ($Flow) { $form.add_Shown({Load-Flow $Flow}) }
[void]$form.ShowDialog()
$form.Dispose()
