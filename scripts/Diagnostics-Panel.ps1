# Session diagnostics and navigation; no persistent logs unless exported.
$script:issueById=@{}
$script:debugEntries=[Collections.Generic.List[string]]::new()
$diagTabs=[Windows.Forms.TabControl]::new();$diagTabs.Dock='Fill'
$problemsTab=[Windows.Forms.TabPage]::new('Problems')
$debugTab=[Windows.Forms.TabPage]::new('Debug log')
$diagTabs.TabPages.AddRange(@($problemsTab,$debugTab))
$diagBar=[Windows.Forms.FlowLayoutPanel]::new();$diagBar.Dock='Top';$diagBar.Height=31
$diagFilter=[Windows.Forms.ComboBox]::new();$diagFilter.DropDownStyle='DropDownList';$diagFilter.Width=110
[void]$diagFilter.Items.AddRange(@('All','Errors','Warnings'));$diagFilter.SelectedIndex=0
$diagCopy=[Windows.Forms.Button]::new();$diagCopy.Text='Copy details';$diagCopy.AutoSize=$true
$diagSummary=[Windows.Forms.Label]::new();$diagSummary.AutoSize=$true;$diagSummary.Padding=[Windows.Forms.Padding]::new(5,6,0,0)
$diagBar.Controls.AddRange(@($diagFilter,$diagCopy,$diagSummary))
$diagList=[Windows.Forms.ListView]::new();$diagList.Dock='Fill';$diagList.View='Details';$diagList.FullRowSelect=$true;$diagList.MultiSelect=$false
[void]$diagList.Columns.Add('Severity',75);[void]$diagList.Columns.Add('Block',65);[void]$diagList.Columns.Add('Source',85);[void]$diagList.Columns.Add('Field',110);[void]$diagList.Columns.Add('Message (click to locate)',650)
$problemsTab.Controls.Add($diagList);$problemsTab.Controls.Add($diagBar)
$logBar=[Windows.Forms.FlowLayoutPanel]::new();$logBar.Dock='Top';$logBar.Height=31
$logCopy=[Windows.Forms.Button]::new();$logCopy.Text='Copy log';$logCopy.AutoSize=$true
$logSave=[Windows.Forms.Button]::new();$logSave.Text='Export log';$logSave.AutoSize=$true
$logClear=[Windows.Forms.Button]::new();$logClear.Text='Clear';$logClear.AutoSize=$true
$logBar.Controls.AddRange(@($logCopy,$logSave,$logClear))
$logText=[Windows.Forms.TextBox]::new();$logText.Dock='Fill';$logText.Multiline=$true;$logText.ReadOnly=$true;$logText.ScrollBars='Both';$logText.WordWrap=$false
$debugTab.Controls.Add($logText);$debugTab.Controls.Add($logBar)
$problemsPanel.Controls.Add($diagTabs)
function Update-PanCursor {
    $canvas.Cursor=if($script:panMode -or $script:gesturePan){[Windows.Forms.Cursors]::Hand}else{[Windows.Forms.Cursors]::Default}
}
function Add-DebugEntry([string]$severity,[string]$message) {
    $entry="[$([DateTime]::Now.ToString('HH:mm:ss.fff'))] $severity - $message"
    $script:debugEntries.Add($entry)
    if($script:debugEntries.Count -gt 2000){$script:debugEntries.RemoveAt(0);$logText.Text=$script:debugEntries -join [Environment]::NewLine}
    else{$logText.AppendText($entry+[Environment]::NewLine)}
    if($severity -eq 'Error'){$problemsPanel.Visible=$true;$diagTabs.SelectedTab=$debugTab}
}
function Format-Diagnostic($d) {
    "$($d.severity.ToUpperInvariant()) | #$($d.blockId) | $($d.source) | $($d.field) | $($d.message)"
}
function Refresh-Problems {
    $script:issueById=@{}
    $all=if($script:data){@($script:data.diagnostics | Where-Object {$_})}else{@()}
    $errors=@($all|Where-Object {$_.severity -eq 'error'}).Count
    $warnings=@($all|Where-Object {$_.severity -eq 'warning'}).Count
    $diagSummary.Text="$errors errors | $warnings warnings"
    $problemsButton.Text="Problems ($errors/$warnings)"
    $problemsButton.ForeColor=if($errors){[Drawing.Color]::Crimson}elseif($warnings){[Drawing.Color]::DarkOrange}else{[Drawing.Color]::DarkGreen}
    $diagList.BeginUpdate()
    try{
        $diagList.Items.Clear()
        foreach($d in $all){
            if($d.blockId){
                $id=[string]$d.blockId
                if(!$script:issueById.ContainsKey($id) -or $d.severity -eq 'error'){$script:issueById[$id]=[string]$d.severity}
            }
            if($diagFilter.SelectedIndex -eq 1 -and $d.severity -ne 'error'){continue}
            if($diagFilter.SelectedIndex -eq 2 -and $d.severity -ne 'warning'){continue}
            $item=[Windows.Forms.ListViewItem]::new(([string]$d.severity).ToUpperInvariant())
            $item.ForeColor=if($d.severity -eq 'error'){[Drawing.Color]::Crimson}elseif($d.severity -eq 'warning'){[Drawing.Color]::DarkOrange}else{[Drawing.Color]::Black}
            [void]$item.SubItems.Add([string]$d.blockId);[void]$item.SubItems.Add([string]$d.source);[void]$item.SubItems.Add([string]$d.field);[void]$item.SubItems.Add([string]$d.message)
            $item.Tag=$d;[void]$diagList.Items.Add($item)
        }
    }finally{$diagList.EndUpdate()}
    $canvas.Invalidate()
}
$diagFilter.add_SelectedIndexChanged({Refresh-Problems})
function Navigate-Diagnostic($d) {
    if(!$d){return}
    $id=[string]$d.blockId
    if($id -and $script:byId.ContainsKey($id)){
        $script:armed=$null
        Show-Block $id
        Center-Block $id
    }
}
$diagList.add_MouseClick({
    param($sender,$e)
    if($e.Button -eq 'Left'){
        $hit=$diagList.HitTest($e.Location)
        if($hit.Item){Navigate-Diagnostic $hit.Item.Tag}
    }
})
$diagList.add_KeyDown({
    param($sender,$e)
    if($e.KeyCode -eq 'Enter' -and $diagList.SelectedItems.Count){
        Navigate-Diagnostic $diagList.SelectedItems[0].Tag
        $e.Handled=$true;$e.SuppressKeyPress=$true
    }
})
$diagList.add_DoubleClick({
    if($diagList.SelectedItems.Count){
        $d=$diagList.SelectedItems[0].Tag
        if(!$d.blockId -or !$script:byId.ContainsKey([string]$d.blockId)){
            [void][Windows.Forms.MessageBox]::Show($form,[string]$d.message,'Diagnostic')
        }
    }
})
$diagCopy.add_Click({
    $rows=if($diagList.SelectedItems.Count){@($diagList.SelectedItems)}else{@($diagList.Items)}
    $s=($rows|ForEach-Object {Format-Diagnostic $_.Tag}) -join [Environment]::NewLine
    if($s){[Windows.Forms.Clipboard]::SetText($s)}
})
$logCopy.add_Click({if($logText.Text){[Windows.Forms.Clipboard]::SetText($logText.Text)}})
$logClear.add_Click({$script:debugEntries.Clear();$logText.Clear()})
$logSave.add_Click({
    $d=[Windows.Forms.SaveFileDialog]::new();$d.Filter='Text log (*.txt)|*.txt';$d.DefaultExt='txt';$d.AddExtension=$true
    try{if($d.ShowDialog($form) -eq 'OK'){[IO.File]::WriteAllText($d.FileName,$logText.Text)}}catch{Add-DebugEntry 'Error' $_.Exception.Message}finally{$d.Dispose()}
})
Refresh-Problems
