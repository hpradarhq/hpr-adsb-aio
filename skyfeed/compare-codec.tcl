# Pass the path to PiAware's package/fa_adept_codec directory.
set dir [lindex $argv 0]
foreach f {fa_adept_codec.tcl fa_adept_schema.tcl adept_2.2.codec} {source [file join $dir $f]}
set codec [::fa_adept_codec::new_codec adept 2.2]
foreach packet [lrange $argv 1 end] {
 array unset row
 array set row [split [binary decode hex $packet] "\t"]
 set original $row(!)
 $codec decode row
 puts [array get row]
 $codec encode row
 if {$original ne $row(!)} {error "mismatch"}
}
