// gloire-filter: drive the macOS Accessibility "Color Filters" (the iPhone dopamine trick) from the command line.
//
// Uses the same SPI System Settings uses (MediaAccessibility.framework, MADisplayFilterPref*), then pokes
// universalaccessd through the private UniversalAccess framework so the change applies at once.
// Per-user preferences: run as the logged-in user, never as root.
//
//   gloire-filter status            → {"enabled":true,"type":1,"hue":0.0,"intensity":1.0,"grayscale":true}
//   gloire-filter types             → categories + possible filter types for the colour category
//   gloire-filter set gray|red|off [--hue f] [--intensity f] [--type n]
//   gloire-filter restore <enabled 0|1> <type> <hue> <intensity> [grayscale 0|1]
//   gloire-filter nudge             → only the universalaccessd poke
//
// Verified on macOS 26.5 (Tahoe) against System Settings → Accessibility → Display → Color filters:
//   · the colour category is 1; Grayscale is type 1 and Color Tint is type 16 (hue 0..1, 0 = red; intensity 0..1).
//   · Grayscale is NOT part of the MediaAccessibility colour matrix (the system filter stays identity). System
//     Settings additionally flips `com.apple.universalaccess grayscale`, through UAGrayscaleSetEnabled — so do we.
//   · Screenshots never include Color filters (they are applied at the display), so verify with `status` or by eye.
//
// Exit codes: 0 ok · 1 usage · 2 SPI unavailable · 3 verification mismatch after writing.
#include <CoreFoundation/CoreFoundation.h>
#include <dlfcn.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MA_CATEGORY_COLOR 1
#define MA_TYPE_GRAYSCALE 1
#ifndef MA_TYPE_SINGLE_COLOR
#define MA_TYPE_SINGLE_COLOR 16 /* "Color Tint" — verified with `types`/`status` on macOS 26.5 (see README) */
#endif
#define RED_HUE 0.0
#define RED_INTENSITY 0.9 /* 1.0 zeroes green+blue entirely; 0.9 keeps text legible */

typedef Boolean (*get_enabled_t)(int);
typedef void (*set_enabled_t)(int, Boolean);
typedef int (*get_int_t)(int);
typedef void (*set_int_t)(int, int);
typedef double (*get_float_t)(int); /* the SPI passes hue/intensity as double */
typedef void (*set_float_t)(int, double);
typedef long (*types_for_t)(int); /* bitmask of MADisplayFilterType values */
typedef CFArrayRef (*categories_t)(void);
typedef void (*uad_start_t)(int);
typedef void (*ua_set_bool_t)(Boolean);
typedef Boolean (*ua_get_bool_t)(void);

static struct {
  get_enabled_t getEnabled;
  set_enabled_t setEnabled;
  get_int_t getType;
  set_int_t setType;
  get_float_t getHue;
  set_float_t setHue;
  get_float_t getIntensity;
  set_float_t setIntensity;
  types_for_t typesFor;
  categories_t categories;
} ma;

static struct {
  void* handle;
  uad_start_t start;
  ua_set_bool_t setGrayscale;
  ua_get_bool_t isGrayscale;
} ua;

static int load_ua(void) {
  if (ua.handle) return 1;
  ua.handle = dlopen("/System/Library/PrivateFrameworks/UniversalAccess.framework/UniversalAccess", RTLD_LAZY);
  if (!ua.handle) { fprintf(stderr, "spi-unavailable: UniversalAccess (%s)\n", dlerror()); return 0; }
  ua.start = (uad_start_t)dlsym(ua.handle, "_UniversalAccessDStart");
  if (!ua.start) ua.start = (uad_start_t)dlsym(ua.handle, "UniversalAccessDStart");
  ua.setGrayscale = (ua_set_bool_t)dlsym(ua.handle, "UAGrayscaleSetEnabled");
  ua.isGrayscale = (ua_get_bool_t)dlsym(ua.handle, "UAGrayscaleIsEnabled");
  if (!ua.start || !ua.setGrayscale || !ua.isGrayscale) { fprintf(stderr, "spi-unavailable: UniversalAccess symbols missing\n"); return 0; }
  return 1;
}

static Boolean grayscale_flag(void) { return load_ua() && ua.isGrayscale() ? true : false; }

static int load(void) {
  void* h = dlopen("/System/Library/Frameworks/MediaAccessibility.framework/MediaAccessibility", RTLD_LAZY);
  if (!h) { fprintf(stderr, "spi-unavailable: MediaAccessibility (%s)\n", dlerror()); return 0; }
  ma.getEnabled = (get_enabled_t)dlsym(h, "MADisplayFilterPrefGetCategoryEnabled");
  ma.setEnabled = (set_enabled_t)dlsym(h, "MADisplayFilterPrefSetCategoryEnabled");
  ma.getType = (get_int_t)dlsym(h, "MADisplayFilterPrefGetType");
  ma.setType = (set_int_t)dlsym(h, "MADisplayFilterPrefSetType");
  ma.getHue = (get_float_t)dlsym(h, "MADisplayFilterPrefGetSingleColorHue");
  ma.setHue = (set_float_t)dlsym(h, "MADisplayFilterPrefSetSingleColorHue");
  ma.getIntensity = (get_float_t)dlsym(h, "MADisplayFilterPrefGetSingleColorIntensity");
  ma.setIntensity = (set_float_t)dlsym(h, "MADisplayFilterPrefSetSingleColorIntensity");
  ma.typesFor = (types_for_t)dlsym(h, "MADisplayFilterPrefPossibleTypesForCategory");
  ma.categories = (categories_t)dlsym(h, "MADisplayFilterPrefCopyCategoriesForCurrentPlatform");
  if (!ma.getEnabled || !ma.setEnabled || !ma.getType || !ma.setType || !ma.getHue || !ma.setHue || !ma.getIntensity || !ma.setIntensity) {
    fprintf(stderr, "spi-unavailable: MADisplayFilterPref symbols missing\n");
    return 0;
  }
  return 1;
}

/* universalaccessd only re-reads the display-filter prefs when poked. */
static int nudge(void) {
  if (!load_ua()) return 0;
  CFPreferencesAppSynchronize(CFSTR("com.apple.mediaaccessibility"));
  ua.start(8);
  return 1;
}

/* The WindowServer grayscale flag System Settings toggles alongside the colour category. */
static int set_grayscale_flag(Boolean on) {
  if (!load_ua()) return 0;
  if ((ua.isGrayscale() ? 1 : 0) != (on ? 1 : 0)) ua.setGrayscale(on);
  return 1;
}

static void print_status(void) {
  printf("{\"enabled\":%s,\"type\":%d,\"hue\":%.4f,\"intensity\":%.4f,\"grayscale\":%s}\n",
         ma.getEnabled(MA_CATEGORY_COLOR) ? "true" : "false", ma.getType(MA_CATEGORY_COLOR),
         ma.getHue(MA_CATEGORY_COLOR), ma.getIntensity(MA_CATEGORY_COLOR), grayscale_flag() ? "true" : "false");
}

static void print_array(const char* label, CFArrayRef arr) {
  printf("\"%s\":[", label);
  if (arr) {
    CFIndex n = CFArrayGetCount(arr);
    for (CFIndex i = 0; i < n; i++) {
      CFTypeRef v = CFArrayGetValueAtIndex(arr, i);
      if (i) printf(",");
      if (CFGetTypeID(v) == CFNumberGetTypeID()) {
        long long x = 0;
        CFNumberGetValue((CFNumberRef)v, kCFNumberLongLongType, &x);
        printf("%lld", x);
      } else {
        char buf[256] = "?";
        CFStringRef s = CFCopyDescription(v);
        if (s) { CFStringGetCString(s, buf, sizeof buf, kCFStringEncodingUTF8); CFRelease(s); }
        printf("\"%s\"", buf);
      }
    }
  }
  printf("]");
}

static int verify(Boolean enabled, int type, double hue, double intensity, int checkColor, Boolean grayscale) {
  if ((ma.getEnabled(MA_CATEGORY_COLOR) ? 1 : 0) != (enabled ? 1 : 0)) return 0;
  if ((grayscale_flag() ? 1 : 0) != (grayscale ? 1 : 0)) return 0;
  if (ma.getType(MA_CATEGORY_COLOR) != type) return 0;
  if (checkColor && (fabs(ma.getHue(MA_CATEGORY_COLOR) - hue) > 0.01 || fabs(ma.getIntensity(MA_CATEGORY_COLOR) - intensity) > 0.01)) return 0;
  return 1;
}

static int usage(void) {
  fprintf(stderr, "usage: gloire-filter status | types | set gray|red|off [--hue f] [--intensity f] [--type n] | restore <0|1> <type> <hue> <intensity> [grayscale 0|1] | nudge\n");
  return 1;
}

int main(int argc, char** argv) {
  if (argc < 2) return usage();
  const char* cmd = argv[1];
  if (!load()) return 2;

  if (!strcmp(cmd, "status")) { print_status(); return 0; }

  if (!strcmp(cmd, "types")) {
    printf("{");
    print_array("categories", ma.categories ? ma.categories() : NULL);
    long mask = ma.typesFor ? ma.typesFor(MA_CATEGORY_COLOR) : 0;
    printf(",\"colorTypesMask\":%ld,\"colorTypes\":[", mask);
    for (int bit = 0, first = 1; bit < 16; bit++) if (mask & (1L << bit)) { printf("%s%ld", first ? "" : ",", 1L << bit); first = 0; }
    printf("],\"current\":");
    fflush(stdout);
    print_status();
    printf("}\n");
    return 0;
  }

  if (!strcmp(cmd, "nudge")) return nudge() ? 0 : 2;

  if (!strcmp(cmd, "set")) {
    if (argc < 3) return usage();
    const char* what = argv[2];
    double hue = RED_HUE, intensity = RED_INTENSITY;
    int tint = MA_TYPE_SINGLE_COLOR;
    for (int i = 3; i + 1 < argc; i += 2) {
      if (!strcmp(argv[i], "--hue")) hue = atof(argv[i + 1]);
      else if (!strcmp(argv[i], "--intensity")) intensity = atof(argv[i + 1]);
      else if (!strcmp(argv[i], "--type")) tint = atoi(argv[i + 1]);
      else return usage();
    }
    if (!strcmp(what, "off")) {
      int type = ma.getType(MA_CATEGORY_COLOR);
      ma.setEnabled(MA_CATEGORY_COLOR, false);
      if (!set_grayscale_flag(false) || !nudge()) return 2;
      if (!verify(false, type, 0, 0, 0, false)) { fprintf(stderr, "verify-failed\n"); print_status(); return 3; }
    } else if (!strcmp(what, "gray")) {
      ma.setType(MA_CATEGORY_COLOR, MA_TYPE_GRAYSCALE);
      ma.setEnabled(MA_CATEGORY_COLOR, true);
      if (!set_grayscale_flag(true) || !nudge()) return 2;
      if (!verify(true, MA_TYPE_GRAYSCALE, 0, 0, 0, true)) { fprintf(stderr, "verify-failed\n"); print_status(); return 3; }
    } else if (!strcmp(what, "red")) {
      ma.setType(MA_CATEGORY_COLOR, tint);
      ma.setHue(MA_CATEGORY_COLOR, hue);
      ma.setIntensity(MA_CATEGORY_COLOR, intensity);
      ma.setEnabled(MA_CATEGORY_COLOR, true);
      if (!set_grayscale_flag(false) || !nudge()) return 2;
      if (!verify(true, tint, hue, intensity, 1, false)) { fprintf(stderr, "verify-failed\n"); print_status(); return 3; }
    } else return usage();
    print_status();
    return 0;
  }

  if (!strcmp(cmd, "restore")) {
    if (argc < 6) return usage();
    Boolean enabled = atoi(argv[2]) ? true : false;
    int type = atoi(argv[3]);
    double hue = atof(argv[4]), intensity = atof(argv[5]);
    /* Older snapshots have no grayscale field: infer it the way System Settings would. */
    Boolean grayscale = argc > 6 ? (atoi(argv[6]) ? true : false) : (enabled && type == MA_TYPE_GRAYSCALE);
    ma.setType(MA_CATEGORY_COLOR, type);
    ma.setHue(MA_CATEGORY_COLOR, hue);
    ma.setIntensity(MA_CATEGORY_COLOR, intensity);
    ma.setEnabled(MA_CATEGORY_COLOR, enabled);
    if (!set_grayscale_flag(grayscale) || !nudge()) return 2;
    if (!verify(enabled, type, hue, intensity, 1, grayscale)) { fprintf(stderr, "verify-failed\n"); print_status(); return 3; }
    print_status();
    return 0;
  }

  return usage();
}
