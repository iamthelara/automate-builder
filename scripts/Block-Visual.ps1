# Fixed world-unit block geometry; independent of viewport zoom.
function Get-BlockVisualRects([Drawing.RectangleF]$r) {
    @{
        Id = [Drawing.RectangleF]::new($r.X+4,$r.Y+3,31,11)
        Icon = [Drawing.RectangleF]::new($r.X+34,$r.Y+9,28,21)
        Title = [Drawing.RectangleF]::new($r.X+10,$r.Y+31,76,12)
        Summary = [Drawing.RectangleF]::new($r.X+10,$r.Y+44,76,18)
        Marker = [Drawing.RectangleF]::new($r.Right-12,$r.Y+3,8,8)
    }
}
function New-BlockTextFormat([switch]$Wrap) {
    $f=[Drawing.StringFormat]::new()
    $f.Alignment='Center';$f.LineAlignment='Center';$f.Trimming='EllipsisCharacter'
    $f.FormatFlags=[Drawing.StringFormatFlags]::LineLimit
    if(!$Wrap){$f.FormatFlags=$f.FormatFlags -bor [Drawing.StringFormatFlags]::NoWrap}
    return $f
}
function Draw-BlockText($g,[string]$value,$font,$brush,[Drawing.RectangleF]$rect,$format) {
    if([string]::IsNullOrWhiteSpace($value)){return}
    # Explicit clipping is a final guard against GDI+ painting outside a caption.
    $state=$g.Save()
    try{
        $g.SetClip($rect,[Drawing.Drawing2D.CombineMode]::Intersect)
        $g.DrawString(($value -replace '\s+',' '),$font,$brush,$rect,$format)
    }finally{$g.Restore($state)}
}
