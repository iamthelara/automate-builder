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
$node = Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1
$nodeVersion = & $node.Source -p 'process.versions.node'
if ($LASTEXITCODE -ne 0 -or [version]$nodeVersion -lt [version]'24.12.0') { throw 'Node.js 24.12 or newer is required.' }
$script:data = $null
$script:byId = @{}
$script:rects = @{}
$script:zoom = 1.0
$script:panX = 0.0
$script:panY = 0.0
$script:bounds = [Drawing.RectangleF]::Empty
$script:drag = $false
$script:panMode = $false
$script:gesturePan = $false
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
$newFlow = [Windows.Forms.Button]::new(); $newFlow.Text = 'New FLO'; $newFlow.AutoSize = $true
$open = [Windows.Forms.Button]::new(); $open.Text = 'Open FLO'; $open.AutoSize = $true
$importJson = [Windows.Forms.Button]::new(); $importJson.Text = 'Import JSON'; $importJson.AutoSize = $true
$saveButton = [Windows.Forms.Button]::new(); $saveButton.Text = 'Save'; $saveButton.AutoSize = $true
$saveAsButton = [Windows.Forms.Button]::new(); $saveAsButton.Text = 'Save As'; $saveAsButton.AutoSize = $true
$saveButton.Enabled = $false; $saveAsButton.Enabled = $false
$search = [Windows.Forms.TextBox]::new(); $search.Width = 210; $search.PlaceholderText = 'Search ID, block, arguments'
$minus = [Windows.Forms.Button]::new(); $minus.Text = '-'; $minus.Width = 40
$plus = [Windows.Forms.Button]::new(); $plus.Text = '+'; $plus.Width = 40
$fit = [Windows.Forms.Button]::new(); $fit.Text = 'Fit'; $fit.Width = 55
$export = [Windows.Forms.Button]::new(); $export.Text = 'Export JSON'; $export.AutoSize = $true
$status = [Windows.Forms.Label]::new(); $status.AutoSize = $true; $status.Padding = [Windows.Forms.Padding]::new(6,8,0,0)
$reset = [Windows.Forms.Button]::new(); $reset.Text = '100%'; $reset.AutoSize = $true
$theme = [Windows.Forms.Button]::new(); $theme.Text = 'Dark'; $theme.AutoSize = $true
$hand = [Windows.Forms.CheckBox]::new(); $hand.Appearance = 'Button'; $hand.Text = 'Hand / Pan'; $hand.AutoSize = $true
$problemsButton = [Windows.Forms.Button]::new(); $problemsButton.Text = 'Problems'; $problemsButton.AutoSize = $true
$bar.Controls.AddRange(@($newFlow,$open,$saveButton,$saveAsButton,$importJson,$export,$search,$hand,$minus,$plus,$fit,$reset,$theme,$problemsButton))
$bar.WrapContents = $true; $bar.AutoSize = $true; $bar.AutoSizeMode = 'GrowAndShrink'
$status.Dock = 'Bottom'; $status.AutoSize = $false; $status.Height = 27
$status.Text = 'Create a new FLO, open a FLO or import JSON.'
$split = [Windows.Forms.SplitContainer]::new(); $split.Dock = 'Fill'; $split.Width = 1160; $split.SplitterDistance = 370
$left = [Windows.Forms.SplitContainer]::new(); $left.Dock = 'Fill'; $left.Orientation = 'Horizontal'; $left.Height = 750; $left.SplitterDistance = 390
$list = [Windows.Forms.ListView]::new(); $list.Dock = 'Fill'; $list.View = 'Details'; $list.FullRowSelect = $true; $list.MultiSelect = $false; $list.HideSelection = $false
[void]$list.Columns.Add('ID',70); [void]$list.Columns.Add('Block',270)
$detail = [Windows.Forms.TextBox]::new(); $detail.Dock = 'Fill'; $detail.Multiline = $true; $detail.ReadOnly = $true; $detail.ScrollBars = 'Both'; $detail.WordWrap = $false; $detail.Font = [Drawing.Font]::new('Consolas',10)
$left.Panel1.Controls.Add($list); $left.Panel2.Controls.Add($detail); $split.Panel1.Controls.Add($left)
$scroll = [Windows.Forms.Panel]::new(); $scroll.Dock = 'Fill'; $scroll.AutoScroll = $false
$canvas = [Windows.Forms.Panel]::new(); $canvas.BackColor = [Drawing.Color]::FromArgb(250,249,251); $canvas.Dock = 'Fill'; $canvas.TabStop = $true
$prop = [Windows.Forms.Control].GetProperty('DoubleBuffered',[Reflection.BindingFlags]'Instance,NonPublic'); $prop.SetValue($canvas,$true)
$scroll.Controls.Add($canvas)
$problemsPanel = [Windows.Forms.Panel]::new(); $problemsPanel.Dock = 'Bottom'; $problemsPanel.Height = 200
$split.Panel2.Controls.Add($scroll); $split.Panel2.Controls.Add($problemsPanel); $form.Controls.Add($split); $form.Controls.Add($status); $form.Controls.Add($bar)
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
            $decodeLog = & $node.Source (Join-Path $root 'tools\view-flow.ts') $path $temp 2>&1
            if ($LASTEXITCODE -ne 0) { throw ('Unable to decode FLO: '+ (($decodeLog | ForEach-Object { [string]$_ }) -join [Environment]::NewLine)) }
            $decoded = Get-Content -LiteralPath $temp -Raw -Encoding utf8 | ConvertFrom-Json -Depth 100
        } finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force } }
        $script:data = $decoded; $script:byId = @{}; $script:selected = ''
        foreach ($b in $decoded.blocks) { $script:byId[[string]$b.id] = $b }
        $script:zoom = 1.0; $detail.Clear(); $search.Clear()
        Refresh-List; Layout-Graph; Refresh-Problems; Fit-Graph
        Add-DebugEntry 'Info' "Decoded $($decoded.blocks.Count) blocks and $($decoded.connections.Count) connections; format v$($decoded.version)."
        return $true
    } catch { Show-EditorError $_.Exception.Message; return $false }
    finally { $form.UseWaitCursor = $false }
}
. (Join-Path $PSScriptRoot 'Block-Visual.ps1')
function Draw-Port($g,[double]$x,[double]$y,[string]$label,[string]$color,$font,$format) {
    $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
    try {
        $r = [Drawing.RectangleF]::new($x-8,$y-8,16,16)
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
        '^FlowBeginning$' { return '⚙' }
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
    $summaryFont = [Drawing.Font]::new('Segoe UI',8,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $bold = [Drawing.Font]::new('Segoe UI Symbol',18,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $small = [Drawing.Font]::new('Segoe UI',8,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
    $portFont = [Drawing.Font]::new('Segoe UI',7,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
    $format = New-BlockTextFormat
    $wrapFormat = New-BlockTextFormat -Wrap
    $idFormat = New-BlockTextFormat; $idFormat.Alignment='Near'
    $fill = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#343434'}else{'#E9E9E9'})))
    $ink = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#F1F1F1'}else{'#252525'})))
    $muted = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#AAAAAA'}else{'#888888'})))
    $dots = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#494949'}else{'#DDDDDD'})))
    $iconFont = $null
    if($script:iconCollection -and $script:iconCollection.Families.Count){ $iconFont=[Drawing.Font]::new($script:iconCollection.Families[0],18,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel) }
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
            $alpha = if ($script:selected -and !$selectedEdge) { 150 } elseif($selectedEdge){255}else{220}
            $width = if ($selectedEdge) { 2.5 } else { 1.6 }
            $pen = [Drawing.Pen]::new([Drawing.Color]::FromArgb($alpha,$base),[single][Math]::Max($width,0.65/$z))
            $pen.StartCap='Round';$pen.EndCap='Round';$pen.LineJoin='Round'
            try { Draw-Lane $g $pen $c.points } finally { $pen.Dispose() }
        }
        foreach ($b in $script:data.blocks) {
            $r = $script:rects[[string]$b.id]
            if ($r.Right+16 -lt $leftX -or $r.Left-16 -gt $rightX -or $r.Bottom+16 -lt $topY -or $r.Top-16 -gt $bottomY) { continue }
            $vr=Get-BlockVisualRects $r
            $isSelected=([string]$b.id -eq $script:selected)
            $selectedBrush=$null
            if($isSelected){$selectedBrush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($(if($script:dark){'#263E50'}else{'#DCEEFF'})))}
            $brush=if($isSelected){$selectedBrush}else{$fill}
            $card = Rounded-Card $r 6
            try {
                $g.FillPath($brush,$card)
                if($isSelected){
                    $border=[Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#218AE6'),1.5)
                    try{$g.DrawPath($border,$card)}finally{$border.Dispose()}
                }
            } finally { $card.Dispose();if($selectedBrush){$selectedBrush.Dispose()} }
            if($script:issueById.ContainsKey([string]$b.id)){
                $issue=$script:issueById[[string]$b.id]
                $dot=if($issue -eq 'error'){[Drawing.Brushes]::Crimson}else{[Drawing.Brushes]::DarkOrange}
                $g.FillEllipse($dot,$vr.Marker)
            }
            if ($z -ge 0.55) {
                Draw-BlockText $g ([string]$b.id) $small $muted $vr.Id $idFormat
                $title = [string]($b.title ?? $b.type)
                $symbol = Block-Symbol ([string]$b.type)
                $symbolFont = $bold
                if ($iconFont -and $b.iconCode) { $symbol=[string][char][int]$b.iconCode; $symbolFont=$iconFont }
                Draw-BlockText $g $symbol $symbolFont $ink $vr.Icon $format
                Draw-BlockText $g $title $font $ink $vr.Title $format
                $caption=[string]($b.description ?? '')
                if($caption.StartsWith($title,[StringComparison]::Ordinal)){
                    $caption=$caption.Substring($title.Length).TrimStart()
                }
                if($caption -and $caption -ne $title){
                    Draw-BlockText $g $caption $summaryFont $ink $vr.Summary $wrapFormat
                }
            }
            if ($z -ge 0.25) {
                if ($b.inputPort) { Draw-Port $g ($r.X+48) $r.Y 'IN' '#218AE6' $portFont $format }
                foreach ($p in $b.ports) {
                    if ($p.side -eq 'right') { Draw-Port $g $r.Right ($r.Y+36) $p.label $p.color $portFont $format }
                    else { Draw-Port $g ($r.X+48) $r.Bottom $p.label $p.color $portFont $format }
                }
            }
        }
    } finally { if($iconFont){$iconFont.Dispose()}; $dots.Dispose(); $muted.Dispose(); $ink.Dispose(); $fill.Dispose(); $idFormat.Dispose(); $wrapFormat.Dispose(); $format.Dispose(); $portFont.Dispose(); $summaryFont.Dispose(); $small.Dispose(); $bold.Dispose(); $font.Dispose() }
})
$canvas.add_MouseDown({
    param($sender,$e)
    if($e.Button -ne 'Left' -and $e.Button -ne 'Middle'){return}
    [void]$canvas.Focus()
    $script:gesturePan = $script:panMode -or $e.Button -eq 'Middle'
    $script:moveBlock = $null
    if($script:gesturePan){$canvas.Cursor=[Windows.Forms.Cursors]::Hand}
    if(!$script:gesturePan -and $script:current -and !$script:data.aheadOfBuild -and ([Windows.Forms.Control]::ModifierKeys -band [Windows.Forms.Keys]::Shift)){
        $wx=[single](($e.X-$script:panX)/$script:zoom);$wy=[single](($e.Y-$script:panY)/$script:zoom)
        foreach($id in $script:rects.Keys){if($script:rects[$id].Contains($wx,$wy)){$script:moveBlock=[string]$id;break}}
    }
    $script:drag = $true; $script:moved = $false; $script:lastMouse = $e.Location; $script:downMouse = $e.Location; $canvas.Capture = $true
})
$canvas.add_MouseMove({
    param($sender,$e)
    if (!$script:drag) { return }
    if ([Math]::Abs($e.X-$script:downMouse.X)+[Math]::Abs($e.Y-$script:downMouse.Y) -gt 3) { $script:moved = $true }
    if ($script:moved -and !$script:moveBlock) {
        $canvas.Cursor = [Windows.Forms.Cursors]::Hand
        $script:panX += $e.X-$script:lastMouse.X; $script:panY += $e.Y-$script:lastMouse.Y
        $script:fitMode = $false; $canvas.Invalidate()
    }
    $script:lastMouse = $e.Location
})
$canvas.add_MouseUp({
    param($sender,$e)
    if(!$script:drag){return}
    $script:drag = $false; $canvas.Capture = $false
    if($script:gesturePan){$script:gesturePan=$false;Update-PanCursor;return}
    Update-PanCursor
    if ($script:moved) {
        if($script:moveBlock -and $script:byId.ContainsKey($script:moveBlock)){
            $b=$script:byId[$script:moveBlock]
            $nx=[int][Math]::Round($b.x+($e.X-$script:downMouse.X)/$script:zoom/24)
            $ny=[int][Math]::Round($b.y+($e.Y-$script:downMouse.Y)/$script:zoom/24)
            if($nx -ne $b.x -or $ny -ne $b.y){Apply-Request @{op='move';id=$script:moveBlock;x=$nx;y=$ny}}
        }
        $script:moveBlock=$null;return
    }
    $x = [single](($e.X-$script:panX)/$script:zoom); $y = [single](($e.Y-$script:panY)/$script:zoom)
    if($script:current -and !$script:data.aheadOfBuild -and $script:zoom -ge 0.4){
        if($script:armed){
            foreach($id in $script:rects.Keys){if($script:byId[$id].inputPort -and $script:rects[$id].Contains($x,$y)){
                $pending=$script:armed;$script:armed=$null;Apply-Request @{op='connect';id=$pending.id;port=$pending.port;to=[string]$id};return
            }}
            $script:armed=$null;Update-Status
        }
        foreach($id in $script:rects.Keys){$r=$script:rects[$id];foreach($p in $script:byId[$id].ports){
            $ax=if($p.side -eq 'right'){$r.Right}else{$r.X+48};$ay=if($p.side -eq 'right'){$r.Y+36}else{$r.Bottom}
            if(([Math]::Pow($x-$ax,2)+[Math]::Pow($y-$ay,2)) -le 100){
                Show-Block $id;$script:armed=@{id=[string]$id;port=[string]$p.field};$status.Text="Connect #$id $($p.label): click target block";return
            }
        }}
    }
    foreach ($id in $script:rects.Keys) { if ($script:rects[$id].Contains($x,$y)) { Show-Block $id; break } }
})
$canvas.add_MouseWheel({param($sender,$e) Zoom-At ($script:zoom*[Math]::Pow(1.2,$e.Delta/120.0)) $e.X $e.Y})
$canvas.add_Resize({if($script:fitMode){Fit-Graph}else{$canvas.Invalidate()}})
$list.add_SelectedIndexChanged({ if($list.SelectedItems.Count){ $id = [string]$list.SelectedItems[0].Tag; Show-Block $id; Center-Block $id } })
$search.add_TextChanged({Refresh-List})
$newFlow.add_Click({Open-Document '' 'new'})
$open.add_Click({Choose-File 'open'})
$importJson.add_Click({Choose-File 'import'})
$saveButton.add_Click({[void](Save-Document)})
$saveAsButton.add_Click({[void](Save-Document -As)})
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
. (Join-Path $PSScriptRoot 'Diagnostics-Panel.ps1')
. (Join-Path $PSScriptRoot 'Editor-Commands.ps1')
$hand.add_CheckedChanged({
    $script:panMode=$hand.Checked
    if($script:panMode){$script:armed=$null}
    Update-PanCursor
})
$canvas.add_MouseEnter({Update-PanCursor})
$canvas.add_MouseCaptureChanged({
    if(!$canvas.Capture -and $script:drag){$script:drag=$false;$script:gesturePan=$false;$script:moveBlock=$null;Update-PanCursor}
})
$problemsButton.add_Click({$problemsPanel.Visible=!$problemsPanel.Visible})

if ($Flow) { $form.add_Shown({Open-Document $Flow 'open'}) }
[void]$form.ShowDialog()
$form.Dispose()
if($script:iconCollection){$script:iconCollection.Dispose()}
