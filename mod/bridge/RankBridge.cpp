#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <string.h>

// One writer per direction. Hold the mutex only for copies, never while starting WebView2.
struct Channel {
    ULONGLONG heartbeat;
    char state[8192];
    char reply[8192];
};
static HANDLE mapping, gate;
static Channel* channel;
static WCHAR name[100];
static volatile LONG running;
static volatile LONG launchError;
extern "C" IMAGE_DOS_HEADER __ImageBase;

static DWORD WINAPI runWindow(void*) {
    WCHAR exe[2048], command[2304];
    DWORD n = GetModuleFileNameW((HMODULE)&__ImageBase, exe, ARRAYSIZE(exe));
    if (n && n < ARRAYSIZE(exe) - 32 && wcsrchr(exe, L'\\')) {
        wcscpy_s(wcsrchr(exe, L'\\'), 32, L"\\..\\data\\RankWindow.exe");
        swprintf_s(command, L"\"%s\" %lu %s", exe, GetCurrentProcessId(), name);
        STARTUPINFOW si = { sizeof(si) };
        PROCESS_INFORMATION pi = {};
        if (CreateProcessW(exe, command, nullptr, nullptr, FALSE, 0, nullptr, nullptr, &si, &pi)) {
            InterlockedExchange(&launchError, 0);
            CloseHandle(pi.hThread);
            WaitForSingleObject(pi.hProcess, INFINITE);
            DWORD code = 0;
            GetExitCodeProcess(pi.hProcess, &code);
            CloseHandle(pi.hProcess);
            InterlockedExchange(&launchError, code ? 1 : 0);
        } else InterlockedExchange(&launchError, 1);
    } else InterlockedExchange(&launchError, 1);
    InterlockedExchange(&running, 0);
    return 0;
}

#define EXPORT extern "C" __declspec(dllexport)
EXPORT const char* yxmod_init(const char*) {
    if (channel) return "{}";
    swprintf_s(name, L"Local\\YxpRank-%lu-%llu", GetCurrentProcessId(), GetTickCount64());
    WCHAR lock[128];
    swprintf_s(lock, L"%s-lock", name);
    gate = CreateMutexW(nullptr, FALSE, lock);
    mapping = CreateFileMappingW(INVALID_HANDLE_VALUE, nullptr, PAGE_READWRITE, 0, sizeof(Channel), name);
    if (gate && mapping) channel = (Channel*)MapViewOfFile(mapping, FILE_MAP_ALL_ACCESS, 0, 0, sizeof(Channel));
    return channel ? "{}" : "{\"ok\":false,\"error\":\"rank channel unavailable\"}";
}

// The SDK invokes this on the Unity main thread. Never wait for another process here.
EXPORT const char* exchange(const char* input) {
    static char result[8192];
    static ULONGLONG nextTry;
    if (!channel || !input || strlen(input) >= sizeof(channel->state)) return "{}";
    DWORD wait = WaitForSingleObject(gate, 0);
    if (wait != WAIT_OBJECT_0 && wait != WAIT_ABANDONED) return "{}";
    auto now = GetTickCount64();
    channel->heartbeat = now;
    strcpy_s(channel->state, input);
    memcpy(result, channel->reply, sizeof(result));
    result[sizeof(result)-1] = 0;
    ReleaseMutex(gate);
    if (!running && now >= nextTry && strcmp(input, "{}") != 0) {
        nextTry = now + 10000;
        if (!InterlockedCompareExchange(&running, 1, 0)) {
            if (!QueueUserWorkItem(runWindow, nullptr, WT_EXECUTELONGFUNCTION)) {
                InterlockedExchange(&launchError, 1);
                InterlockedExchange(&running, 0);
            }
        }
    }
    if (launchError) return "{\"error\":\"RankWindow failed to start\"}";
    return result[0] ? result : "{}";
}

// Results are static storage. The host copies each result before the next call.
EXPORT void yxmod_free(const char*) {}
