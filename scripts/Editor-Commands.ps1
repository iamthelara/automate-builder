# Desktop editing commands. Loaded by Open-FloViewer.ps1.
$script:work = Join-Path ([IO.Path]::GetTempPath()) ('automate-editor-'+[Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($script:work)
$script:current = $null
$script:saved = $null
$script:source = $null
$script:undo = [Collections.Generic.List[string]]::new()
$script:redo = [Collections.Generic.List[string]]::new()
$script:palette = $null
$script:armed = $null
$script:moveBlock = $null

function New-WorkPath([string]$extension='flo') { Join-Path $script:work ([Guid]::NewGuid().ToString('N')+'.'+$extension) }
function Show-EditorError([string]$message) { Add-DebugEntry 'Error' $message; [void][Windows.Forms.MessageBox]::Show($form,$message,'Automate Builder','OK','Error') }
function Call-Editor([string[]]$arguments) {
    Add-DebugEntry 'Info' "Editor operation: $($arguments[0])"
    $lines = & $node.Source (Join-Path $root 'tools\edit-flow.ts') @arguments 2>&1
    if ($LASTEXITCODE -ne 0) { throw (($lines | ForEach-Object { [string]$_ }) -join [Environment]::NewLine) }
    return (($lines | ForEach-Object { [string]$_ }) -join [Environment]::NewLine)
}
function Update-DocumentTitle {
    $name = if($script:source){[IO.Path]::GetFileName($script:source)}else{'Untitled.flo'}
    $star = if($script:current -and $script:current -ne $script:saved){' *'}else{''}
    $form.Text = "Automate Builder — $name$star"
    $undoItem.Enabled = $script:undo.Count -gt 0
    $redoItem.Enabled = $script:redo.Count -gt 0
    $editable = [bool]($script:current -and !$script:data.aheadOfBuild)
    foreach($item in @($addItem,$editItem,$deleteItem,$connectItem,$disconnectItem)) { $item.Enabled=$editable }
    foreach($item in @($saveItem,$saveAsItem,$backupItem,$validateItem,$saveButton,$saveAsButton,$export)) { $item.Enabled=[bool]$script:current }
}
function Save-Document([switch]$As) {
    if(!$script:current){return $false}
    $dest = $script:source
    if($As -or !$dest){
        $d=[Windows.Forms.SaveFileDialog]::new();$d.Filter='Automate FLO (*.flo)|*.flo';$d.DefaultExt='flo';$d.AddExtension=$true
        $d.FileName=if($dest){[IO.Path]::GetFileNameWithoutExtension($dest)+'-edited.flo'}else{'Untitled.flo'}
        try {if($d.ShowDialog($form) -ne 'OK'){return $false};$dest=$d.FileName}finally{$d.Dispose()}
    } elseif($script:current -eq $script:saved){return $true}
    if([IO.Path]::GetExtension($dest) -ne '.flo'){Show-EditorError 'Output must be a .flo file.';return $false}
    try{
        $temp=Join-Path ([IO.Path]::GetDirectoryName($dest)) ('.flo-save-'+[Guid]::NewGuid().ToString('N')+'.tmp')
        try {
            [IO.File]::Copy($script:current,$temp)
            if([IO.File]::Exists($dest)){
                $bak=$dest+'.'+[DateTime]::Now.ToString('yyyyMMdd-HHmmssfff')+'.bak'
                [IO.File]::Replace($temp,$dest,$bak)
            }else{[IO.File]::Move($temp,$dest)}
        }finally{if([IO.File]::Exists($temp)){[IO.File]::Delete($temp)}}
        $script:source=$dest;$script:saved=$script:current;Update-DocumentTitle
        Add-DebugEntry 'Info' "Saved native FLO: $([IO.Path]::GetFileName($dest))"
        return $true
    }catch{Show-EditorError $_.Exception.Message;return $false}
}
function Confirm-Discard {
    if(!$script:current -or $script:current -eq $script:saved){return $true}
    $answer=[Windows.Forms.MessageBox]::Show($form,'Save changes to the current flow?','Unsaved flow','YesNoCancel','Question')
    if($answer -eq 'Cancel'){return $false}
    if($answer -eq 'Yes'){return (Save-Document)}
    return $true
}
function Open-Document([string]$path,[string]$mode='open'){
    if(!(Confirm-Discard)){return}
    $next=New-WorkPath
    try {
        switch($mode){
            'new' {[void](Call-Editor @('new','-',$next))}
            'import' {[void](Call-Editor @('import',$path,$next))}
            default {[IO.File]::Copy($path,$next)}
        }
        if(!(Load-Flow $next)){return}
        $script:current=$next;$script:source=if($mode -eq 'open'){$path}else{$null}
        $script:saved=if($mode -eq 'open'){$next}else{$null}
        $script:undo.Clear();$script:redo.Clear();$script:armed=$null
        Update-DocumentTitle
    }catch{Show-EditorError $_.Exception.Message}
}
function Apply-Request($request){
    if(!$script:current){Show-EditorError 'Create or open a flow first.';return}
    $next=New-WorkPath;$req=New-WorkPath 'json'
    $selection=$script:selected
    $z=$script:zoom;$px=$script:panX;$py=$script:panY;$fitWas=$script:fitMode
    $form.UseWaitCursor=$true
    try {
        $request | ConvertTo-Json -Depth 25 -Compress | Set-Content -LiteralPath $req -Encoding utf8
        $response=Call-Editor @('edit',$script:current,$next,$req) | ConvertFrom-Json
        if(!(Load-Flow $next)){return}
        $script:undo.Add($script:current);$script:redo.Clear();$script:current=$next
        $script:fitMode=$fitWas
        if(!$fitWas){$script:zoom=$z;$script:panX=$px;$script:panY=$py}
        if($response.selected){Show-Block ([string]$response.selected)}
        elseif($script:byId.ContainsKey($selection)){Show-Block $selection}
        Update-Status;Update-DocumentTitle;$canvas.Invalidate()
    }catch{Show-EditorError $_.Exception.Message}
    finally{if(Test-Path -LiteralPath $req){Remove-Item -LiteralPath $req -Force};$form.UseWaitCursor=$false}
}
function Restore-Snapshot([bool]$back){
    if($back){$from=$script:undo;$to=$script:redo}else{$from=$script:redo;$to=$script:undo}
    if($from.Count -eq 0){return}
    $next=$from[$from.Count-1]
    if(Load-Flow $next){$to.Add($script:current);$from.RemoveAt($from.Count-1);$script:current=$next;$script:armed=$null;Update-DocumentTitle}
}
function Choose-File([string]$mode){
    $d=[Windows.Forms.OpenFileDialog]::new()
    $d.Filter=if($mode -eq 'import'){'Flow JSON (*.json)|*.json'}else{'Automate FLO (*.flo)|*.flo'}
    try{if($d.ShowDialog($form) -eq 'OK'){
        if($mode -eq 'import'){
            $answer=[Windows.Forms.MessageBox]::Show($form,'Readable JSON may omit native-only fields. A native backup JSON is lossless. Import into a new unsaved flow?','Import JSON','OKCancel','Warning')
            if($answer -ne 'OK'){return}
        }
        Open-Document $d.FileName $mode
    }}finally{$d.Dispose()}
}
function Add-BlockDialog {
    if(!$script:current){return}
    try{if(!$script:palette){$script:palette=@(Call-Editor @('catalog') | ConvertFrom-Json)}}catch{Show-EditorError $_.Exception.Message;return}
    $d=[Windows.Forms.Form]::new();$d.Text='Add block';$d.Width=560;$d.Height=620;$d.StartPosition='CenterParent'
    $q=[Windows.Forms.TextBox]::new();$q.Dock='Top';$q.PlaceholderText='Search block name, category or ID'
    $items=[Windows.Forms.ListView]::new();$items.Dock='Fill';$items.View='Details';$items.FullRowSelect=$true;$items.MultiSelect=$false
    [void]$items.Columns.Add('ID',65);[void]$items.Columns.Add('Block',280);[void]$items.Columns.Add('Category',150)
    $ok=[Windows.Forms.Button]::new();$ok.Text='Add selected block';$ok.Dock='Bottom';$ok.Height=34;$ok.DialogResult='OK'
    $d.Controls.Add($items);$d.Controls.Add($ok);$d.Controls.Add($q);$d.AcceptButton=$ok
    $populate={
        $items.BeginUpdate()
        try{$items.Items.Clear();foreach($b in $script:palette){
            if("$($b.id) $($b.name) $($b.title) $($b.category)".IndexOf($q.Text,[StringComparison]::OrdinalIgnoreCase) -lt 0){continue}
            $i=[Windows.Forms.ListViewItem]::new([string]$b.id);[void]$i.SubItems.Add([string]$b.title);[void]$i.SubItems.Add([string]$b.category);$i.Tag=[int]$b.id;[void]$items.Items.Add($i)
        }}finally{$items.EndUpdate()}
    }
    $q.add_TextChanged($populate);$items.add_DoubleClick({if($items.SelectedItems.Count){$d.DialogResult='OK';$d.Close()}});& $populate
    try{if($d.ShowDialog($form) -eq 'OK' -and $items.SelectedItems.Count){
        $type=[int]$items.SelectedItems[0].Tag
        $x=[int][Math]::Round(($canvas.ClientSize.Width/2-$script:panX)/$script:zoom/24)
        $y=[int][Math]::Round(($canvas.ClientSize.Height/2-$script:panY)/$script:zoom/24)
        if($script:selected -and $script:byId.ContainsKey($script:selected)){$b=$script:byId[$script:selected];$x=$b.x;$y=$b.y+6}
        while(@($script:data.blocks | Where-Object {[Math]::Abs($_.x-$x) -lt 4 -and [Math]::Abs($_.y-$y) -lt 3}).Count){$y+=6}
        Apply-Request @{op='add';typeId=$type;x=$x;y=$y}
        if($script:selected){Center-Block $script:selected}
    }}finally{$d.Dispose()}
}
function Edit-BlockDialog {
    if(!$script:selected -or !$script:byId.ContainsKey($script:selected)){return}
    $b=$script:byId[$script:selected]
    $d=[Windows.Forms.Form]::new();$d.Text="Edit #$($b.id) $($b.title)";$d.Width=850;$d.Height=650;$d.StartPosition='CenterParent'
    $header=[Windows.Forms.FlowLayoutPanel]::new();$header.Dock='Top';$header.Height=38
    $lx=[Windows.Forms.Label]::new();$lx.Text='Grid X';$lx.AutoSize=$true
    $x=[Windows.Forms.TextBox]::new();$x.Text=[string]$b.x;$x.Width=75
    $ly=[Windows.Forms.Label]::new();$ly.Text='Grid Y';$ly.AutoSize=$true
    $y=[Windows.Forms.TextBox]::new();$y.Text=[string]$b.y;$y.Width=75
    $header.Controls.AddRange(@($lx,$x,$ly,$y))
    $grid=[Windows.Forms.DataGridView]::new();$grid.Dock='Fill';$grid.AllowUserToAddRows=$false;$grid.AllowUserToDeleteRows=$false;$grid.RowHeadersVisible=$false
    [void]$grid.Columns.Add('name','Field');[void]$grid.Columns.Add('kind','Type');[void]$grid.Columns.Add('value','Value / expression')
    $unset=[Windows.Forms.DataGridViewCheckBoxColumn]::new();$unset.Name='unset';$unset.HeaderText='Unset';[void]$grid.Columns.Add($unset)
    $grid.Columns[0].Width=175;$grid.Columns[1].Width=115;$grid.Columns[2].AutoSizeMode='Fill';$grid.Columns[3].Width=55
    $grid.Columns[0].ReadOnly=$true;$grid.Columns[1].ReadOnly=$true
    foreach($f in $b.fields){
        $i=$grid.Rows.Add();$r=$grid.Rows[$i];$r.Tag=$f
        $r.Cells[0].Value=[string]$f.name;$r.Cells[1].Value=[string]$f.kind
        $r.Cells[2].Value=if($null -eq $f.value){''}else{[string]$f.value};$r.Cells[3].Value=($null -eq $f.value)
        if(!$f.editable){$r.ReadOnly=$true;$r.DefaultCellStyle.BackColor=[Drawing.Color]::Gainsboro}
    }
    $grid.add_CellEndEdit({param($s,$e) if($e.RowIndex -ge 0 -and $e.ColumnIndex -eq 2){$grid.Rows[$e.RowIndex].Cells[3].Value=$false}})
    $grid.add_CurrentCellDirtyStateChanged({if($grid.IsCurrentCellDirty -and $grid.CurrentCell -is [Windows.Forms.DataGridViewCheckBoxCell]){[void]$grid.CommitEdit('Commit')}})
    $ok=[Windows.Forms.Button]::new();$ok.Text='Apply changes';$ok.Dock='Bottom';$ok.Height=35;$ok.DialogResult='OK'
    $tip=[Windows.Forms.Label]::new();$tip.Text='Expressions use Automate syntax. Quote literal strings; Unset clears nullable fields. Grey fields are preserved.';$tip.Dock='Bottom';$tip.Height=28
    $d.Controls.Add($grid);$d.Controls.Add($header);$d.Controls.Add($tip);$d.Controls.Add($ok);$d.AcceptButton=$ok
    try{if($d.ShowDialog($form) -eq 'OK'){
        [void]$grid.EndEdit()
        $changes=@{}
        foreach($r in $grid.Rows){
            $f=$r.Tag;if(!$f.editable){continue}
            $value=if([bool]$r.Cells[3].Value){$null}else{[string]$r.Cells[2].Value}
            if(($null -eq $value -and $null -ne $f.value) -or ($null -ne $value -and ($null -eq $f.value -or $value -cne [string]$f.value))){$changes[[string]$f.name]=$value}
        }
        try{$nx=[int]::Parse($x.Text);$ny=[int]::Parse($y.Text)}catch{Show-EditorError 'Coordinates must be whole numbers.';return}
        if($changes.Count -or $nx -ne $b.x -or $ny -ne $b.y){Apply-Request @{op='edit';id=[string]$b.id;x=$nx;y=$ny;fields=$changes}}
    }}finally{$d.Dispose()}
}
function Delete-Selected {
    if(!$script:selected){return}
    if([Windows.Forms.MessageBox]::Show($form,"Delete block #$script:selected and all its connections?",'Delete block','YesNo','Warning') -eq 'Yes'){Apply-Request @{op='delete';id=$script:selected}}
}
function Connection-Dialog([switch]$Remove){
    if(!$script:selected -or !$script:byId.ContainsKey($script:selected)){return}
    $b=$script:byId[$script:selected]
    $ports=@($b.ports)
    if($Remove){$ports=@($ports | Where-Object {$p=$_;@($script:data.connections|Where-Object{$_.from -eq $b.id -and $_.port -eq $p.field}).Count})}
    if(!$ports.Count){Show-EditorError 'This block has no available output port.';return}
    $d=[Windows.Forms.Form]::new();$d.Text=if($Remove){'Disconnect output'}else{'Connect output to block'};$d.Width=540;$d.Height=205;$d.StartPosition='CenterParent'
    $panel=[Windows.Forms.FlowLayoutPanel]::new();$panel.Dock='Fill';$panel.FlowDirection='TopDown';$panel.WrapContents=$false
    $p=[Windows.Forms.ComboBox]::new();$p.DropDownStyle='DropDownList';$p.Width=480
    foreach($port in $ports){[void]$p.Items.Add("$($port.label) — $($port.field)")};$p.SelectedIndex=0
    $targets=@($script:data.blocks | Where-Object {$_.inputPort})
    $t=[Windows.Forms.ComboBox]::new();$t.DropDownStyle='DropDownList';$t.Width=480
    foreach($target in $targets){[void]$t.Items.Add("#$($target.id) — $($target.title)")};if($targets.Count){$t.SelectedIndex=0}
    $ok=[Windows.Forms.Button]::new();$ok.Text=if($Remove){'Disconnect'}else{'Connect / replace'};$ok.AutoSize=$true;$ok.DialogResult='OK'
    $panel.Controls.Add($p);if(!$Remove){$panel.Controls.Add($t)};$panel.Controls.Add($ok);$d.Controls.Add($panel);$d.AcceptButton=$ok
    try{if($d.ShowDialog($form) -eq 'OK'){
        $port=$ports[$p.SelectedIndex].field
        if($Remove){Apply-Request @{op='disconnect';id=[string]$b.id;port=$port}}
        elseif($t.SelectedIndex -ge 0){Apply-Request @{op='connect';id=[string]$b.id;port=$port;to=[string]$targets[$t.SelectedIndex].id}}
    }}finally{$d.Dispose()}
}
function Export-NativeBackup {
    if(!$script:current){return}
    $d=[Windows.Forms.SaveFileDialog]::new();$d.Filter='Native backup JSON (*.json)|*.json';$d.DefaultExt='json';$d.AddExtension=$true;$d.FileName='flow-native-backup.json'
    try{if($d.ShowDialog($form) -eq 'OK'){
        $temp=New-WorkPath 'json'
        [void](Call-Editor @('backup',$script:current,$temp));[IO.File]::Copy($temp,$d.FileName,$true)
    }}catch{Show-EditorError $_.Exception.Message}finally{$d.Dispose()}
}
function Show-Validation {
    if(!$script:data){return}
    $lines=@($script:data.structural)+@($script:data.findings|ForEach-Object{"$($_.severity) #$($_.blockId) $($_.message)"})
    $msg=if($lines.Count){$lines -join [Environment]::NewLine}else{'No structural or lint findings.'}
    $d=[Windows.Forms.Form]::new();$d.Text='Static validation';$d.Width=750;$d.Height=500;$d.StartPosition='CenterParent'
    $t=[Windows.Forms.TextBox]::new();$t.Multiline=$true;$t.ReadOnly=$true;$t.Dock='Fill';$t.ScrollBars='Both';$t.Text=$msg;$d.Controls.Add($t)
    try{[void]$d.ShowDialog($form)}finally{$d.Dispose()}
}
function Menu-Item($parent,[string]$label,[string]$shortcut,$handler) {
    $i=[Windows.Forms.ToolStripMenuItem]::new($label)
    if($shortcut){$i.ShortcutKeys=[Windows.Forms.Keys]$shortcut}
    $i.add_Click($handler);[void]$parent.DropDownItems.Add($i);return $i
}
$menu=[Windows.Forms.MenuStrip]::new();$menu.Dock='Top'
$fileMenu=[Windows.Forms.ToolStripMenuItem]::new('&File');$editMenu=[Windows.Forms.ToolStripMenuItem]::new('&Edit')
[void]$menu.Items.Add($fileMenu);[void]$menu.Items.Add($editMenu)
[void](Menu-Item $fileMenu '&New FLO' 'Control,N' {Open-Document '' 'new'})
[void](Menu-Item $fileMenu '&Open FLO...' 'Control,O' {Choose-File 'open'})
[void](Menu-Item $fileMenu '&Import JSON...' '' {Choose-File 'import'})
$saveItem=Menu-Item $fileMenu '&Save' 'Control,S' {[void](Save-Document)}
$saveAsItem=Menu-Item $fileMenu 'Save &as...' 'Control,Shift,S' {[void](Save-Document -As)}
$backupItem=Menu-Item $fileMenu 'Export lossless native backup JSON...' '' {Export-NativeBackup}
$validateItem=Menu-Item $fileMenu 'Validate flow...' '' {Show-Validation}
$undoItem=Menu-Item $editMenu '&Undo' 'Control,Z' {Restore-Snapshot $true}
$redoItem=Menu-Item $editMenu '&Redo' 'Control,Y' {Restore-Snapshot $false}
$addItem=Menu-Item $editMenu '&Add block...' 'Control,B' {Add-BlockDialog}
$editItem=Menu-Item $editMenu 'Edit selected block...' 'F2' {Edit-BlockDialog}
$deleteItem=Menu-Item $editMenu 'Delete selected block...' '' {Delete-Selected}
$connectItem=Menu-Item $editMenu 'Connect selected output...' '' {Connection-Dialog}
$disconnectItem=Menu-Item $editMenu 'Disconnect selected output...' '' {Connection-Dialog -Remove}
$form.MainMenuStrip=$menu;$form.Controls.Add($menu);$menu.BringToFront()
$list.add_DoubleClick({if($script:current -and !$script:data.aheadOfBuild){Edit-BlockDialog}})
$canvas.add_DoubleClick({if(!$script:panMode -and $script:current -and !$script:data.aheadOfBuild){Edit-BlockDialog}})
$form.add_FormClosing({param($s,$e) if(!(Confirm-Discard)){$e.Cancel=$true}})
$form.add_FormClosed({if(Test-Path -LiteralPath $script:work){Remove-Item -LiteralPath $script:work -Recurse -Force -ErrorAction SilentlyContinue}})
Update-DocumentTitle
