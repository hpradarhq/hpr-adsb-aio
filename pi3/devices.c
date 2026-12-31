#include <rtl-sdr.h>
#include <stdio.h>
int main(void) {
    unsigned count = rtlsdr_get_device_count();
    fprintf(stderr, "RTL-SDR USB: %u\n", count);
    for (unsigned i = 0; i < count; ++i)
        fprintf(stderr, "%u: %s\n", i, rtlsdr_get_device_name(i));
    if (count != 1) {
        fprintf(stderr, "Connect exactly one supported RTL-SDR for this test.\n");
        return 2;
    }
    return 0;
}
