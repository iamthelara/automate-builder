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
$script:originX = 0
$script:originY = 0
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
$bar.Controls.AddRange(@($open,$search,$minus,$plus,$fit,$export,$status))
$split = [Windows.Forms.SplitContainer]::new(); $split.Dock = 'Fill'; $split.Width = 1160; $split.SplitterDistance = 370
$left = [Windows.Forms.SplitContainer]::new(); $left.Dock = 'Fill'; $left.Orientation = 'Horizontal'; $left.Height = 750; $left.SplitterDistance = 390
$list = [Windows.Forms.ListView]::new(); $list.Dock = 'Fill'; $list.View = 'Details'; $list.FullRowSelect = $true; $list.MultiSelect = $false; $list.HideSelection = $false
[void]$list.Columns.Add('ID',70); [void]$list.Columns.Add('Block',270)
$detail = [Windows.Forms.TextBox]::new(); $detail.Dock = 'Fill'; $detail.Multiline = $true; $detail.ReadOnly = $true; $detail.ScrollBars = 'Both'; $detail.WordWrap = $false; $detail.Font = [Drawing.Font]::new('Consolas',10)
$left.Panel1.Controls.Add($list); $left.Panel2.Controls.Add($detail); $split.Panel1.Controls.Add($left)
$scroll = [Windows.Forms.Panel]::new(); $scroll.Dock = 'Fill'; $scroll.AutoScroll = $true
$canvas = [Windows.Forms.Panel]::new(); $canvas.BackColor = [Drawing.Color]::White; $canvas.Location = [Drawing.Point]::new(0,0)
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
function Layout-Graph {
    $script:rects = @{}
    if (!$script:data -or !$script:data.blocks.Count) { $canvas.Size = [Drawing.Size]::new(600,400); return }
    $xs = @($script:data.blocks | ForEach-Object { [double]$_.x }); $ys = @($script:data.blocks | ForEach-Object { [double]$_.y })
    $script:originX = ($xs | Measure-Object -Minimum).Minimum; $script:originY = ($ys | Measure-Object -Minimum).Minimum
    $z = $script:zoom
    $maxX = 0; $maxY = 0
    foreach ($b in $script:data.blocks) {
        $x = [int](20 + ([double]$b.x - $script:originX)*48*$z)
        $y = [int](20 + ([double]$b.y - $script:originY)*44*$z)
        $w = [int](132*$z); $h = [int](38*$z)
        $script:rects[[string]$b.id] = [Drawing.Rectangle]::new($x,$y,$w,$h)
        $maxX = [Math]::Max($maxX,$x+$w+30); $maxY = [Math]::Max($maxY,$y+$h+30)
    }
    if ($maxX -gt 100000 -or $maxY -gt 100000) { throw 'Graph exceeds the viewer canvas limit. Use a smaller zoom or JSON export.' }
    $canvas.Size = [Drawing.Size]::new([int][Math]::Max(600,$maxX),[int][Math]::Max(400,$maxY))
    $canvas.Invalidate()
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
        Refresh-List; Layout-Graph
        $status.Text = "$($decoded.blocks.Count) blocks | $($decoded.connections.Count) edges | v$($decoded.version)"
        $form.Text = 'Automate Builder — ' + [IO.Path]::GetFileName($path)
    } catch { [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Open failed') }
    finally { $form.UseWaitCursor = $false }
}
$canvas.add_Paint({
    param($sender,$e)
    if (!$script:data) { return }
    $g = $e.Graphics; $g.SmoothingMode = 'AntiAlias'
    $pen = [Drawing.Pen]::new([Drawing.Color]::SlateGray,1.5)
    $arrow = [Drawing.Drawing2D.AdjustableArrowCap]::new(4,5)
    $pen.CustomEndCap = $arrow
    $font = [Drawing.Font]::new('Segoe UI',[single][Math]::Max(6,10*$script:zoom))
    $edgeFont = [Drawing.Font]::new('Segoe UI',[single][Math]::Max(6,8*$script:zoom))
    $format = [Drawing.StringFormat]::new(); $format.Trimming = 'EllipsisCharacter'; $format.FormatFlags = 'NoWrap'
    try {
        foreach ($c in $script:data.connections) {
            $a = $script:rects[[string]$c.from]; $b = $script:rects[[string]$c.to]
            if ($null -eq $a -or $null -eq $b) { continue }
            $ax = [single]($a.X+$a.Width/2); $ay = [single]$a.Bottom; $bx = [single]($b.X+$b.Width/2); $by = [single]$b.Top
            $mid = [single](($ay+$by)/2)
            $g.DrawBezier($pen,$ax,$ay,$ax,$mid,$bx,$mid,$bx,$by)
            if ($script:zoom -ge 0.75) { $g.DrawString([string]$c.port,$edgeFont,[Drawing.Brushes]::DimGray,$ax,$mid) }
        }
        foreach ($b in $script:data.blocks) {
            $r = $script:rects[[string]$b.id]
            $brush = if ([string]$b.id -eq $script:selected) { [Drawing.Brushes]::LightSkyBlue } else { [Drawing.Brushes]::AliceBlue }
            $g.FillRectangle($brush,$r); $g.DrawRectangle([Drawing.Pens]::SteelBlue,$r)
            $rf = [Drawing.RectangleF]::new($r.X+3,$r.Y+3,$r.Width-6,$r.Height-6)
            $g.DrawString(("#"+$b.id+" "+($b.title ?? $b.type)),$font,[Drawing.Brushes]::Black,$rf,$format)
        }
    } finally { $format.Dispose(); $edgeFont.Dispose(); $font.Dispose(); $pen.Dispose(); $arrow.Dispose() }
})
$canvas.add_MouseClick({param($sender,$e) foreach($id in $script:rects.Keys){if($script:rects[$id].Contains($e.Location)){Show-Block $id; break}}})
$list.add_SelectedIndexChanged({ if($list.SelectedItems.Count){ Show-Block ([string]$list.SelectedItems[0].Tag) } })
$search.add_TextChanged({Refresh-List})
$open.add_Click({
    $d = [Windows.Forms.OpenFileDialog]::new(); $d.Filter = 'Automate FLO (*.flo)|*.flo'; $d.Multiselect = $false
    try { if ($d.ShowDialog($form) -eq 'OK') { Load-Flow $d.FileName } } finally { $d.Dispose() }
})
$plus.add_Click({$script:zoom=[Math]::Min(3,$script:zoom*1.25); Layout-Graph})
$minus.add_Click({$script:zoom=[Math]::Max(0.15,$script:zoom/1.25); Layout-Graph})
$fit.add_Click({
    if(!$script:data){return}
    $ratio = [Math]::Min($scroll.ClientSize.Width/[Math]::Max(1,$canvas.Width),$scroll.ClientSize.Height/[Math]::Max(1,$canvas.Height))
    $script:zoom=[Math]::Max(0.05,[Math]::Min(3,$script:zoom*$ratio*0.92)); Layout-Graph
})
$export.add_Click({
    if(!$script:data){return}
    $d=[Windows.Forms.SaveFileDialog]::new(); $d.Filter='JSON (*.json)|*.json'; $d.DefaultExt='json'; $d.AddExtension=$true
    try {if($d.ShowDialog($form) -eq 'OK'){ $script:data | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $d.FileName -Encoding utf8 }} finally {$d.Dispose()}
})
if ($Flow) { $form.add_Shown({Load-Flow $Flow}) }
[void]$form.ShowDialog()
$form.Dispose()
