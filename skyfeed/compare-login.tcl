set c [interp create -safe]
set file [open [lindex $argv 0] r]
set input [read $file]
close $file
$c eval {
    package provide fa_sudo 1
    package provide tryfinallyshim 1
    proc reread_piaware_config {} {}
    proc inspect_sockets_with_netstat {} {}
    proc query_dpkg_names_and_versions {args} {return {}}
    proc piawareConfig {op k} {
        if {$op eq "exists"} {return [expr {$k eq "feeder-id"}]}
        return 12345678-1234-4567-89ab-0123456789ab
    }
    set piawareVersion mock
    set piawareVersionFull mock
}
$c eval $input
puts [$c eval {gather_login_info fields; set fields(feeder_id)}]
