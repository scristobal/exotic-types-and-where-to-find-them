/* relay <command> [arguments]: runs a program and passes on what it prints.
 *
 * Writes lines for the page: any number of "OUT <base64>", and at the end
 * "DONE <exit code> <why>", where why is exit, signal, output (it printed too
 * much) or stopped (somebody sent TERM). The program gets no input, and
 * everything it started ends with it. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

enum { MOST = 100000, PIECE = 3000 };
static volatile sig_atomic_t told;
static void tell(int s) { (void)s; told = 1; }

static void out(const unsigned char *d, int n) {
  static const char code[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  char line[PIECE / 3 * 4 + 16], *w = line;
  w += sprintf(w, "OUT ");
  for (int i = 0; i < n; i += 3) {
    unsigned v = d[i] << 16 | (i + 1 < n ? d[i + 1] << 8 : 0) | (i + 2 < n ? d[i + 2] : 0);
    *w++ = code[v >> 18]; *w++ = code[v >> 12 & 63];
    *w++ = i + 1 < n ? code[v >> 6 & 63] : '='; *w++ = i + 2 < n ? code[v & 63] : '=';
  }
  *w++ = '\n';
  for (char *r = line; r < w;) { ssize_t k = write(1, r, w - r); if (k > 0) r += k; else if (errno != EINTR) exit(1); }
}

int main(int argc, char **argv) {
  if (argc < 2) return 2;
  int p[2];
  if (pipe(p)) return 1;
  struct sigaction a = { .sa_handler = tell };
  sigaction(SIGTERM, &a, 0);
  pid_t child = fork();
  if (child < 0) return 1;
  if (!child) {
    setsid();
    signal(SIGTERM, SIG_DFL);
    dup2(open("/dev/null", O_RDONLY), 0); dup2(p[1], 1); dup2(p[1], 2);
    for (int f = 3; f < 20; f++) close(f);
    execvp(argv[1], argv + 1);
    perror(argv[1]);
    _exit(127);
  }
  close(p[1]);
  fcntl(p[0], F_SETFL, O_NONBLOCK);

  unsigned char buffer[PIECE];
  int have = 0, total = 0, status = 0, ended = 0, open_ = 1;
  const char *why = "exit";
  for (;;) {
    int waiting = 0;
    if (open_) {
      struct pollfd f = { p[0], POLLIN, 0 };
      /* Collect for a moment, so that a line per number doesn't mean a message per number. */
      waiting = poll(&f, 1, ended ? 0 : have ? 30 : 200) <= 0;
      if (!waiting) {
        ssize_t n = read(p[0], buffer + have, PIECE - have);
        if (n > 0) have += n; else if (n == 0) open_ = 0;
      }
    } else if (!ended) usleep(10000);
    if (have && (have == PIECE || waiting || !open_)) { out(buffer, have); total += have; have = 0; }
    if (!ended && waitpid(child, &status, WNOHANG) == child) { ended = 1; continue; }
    if (ended && (waiting || !open_)) break;
    if (told || total >= MOST) { why = told ? "stopped" : "output"; kill(-child, SIGKILL); if (!ended) waitpid(child, &status, 0); break; }
  }
  kill(-child, SIGKILL);
  int code = WIFSIGNALED(status) ? 128 + WTERMSIG(status) : WEXITSTATUS(status);
  if (*why == 'e' && WIFSIGNALED(status)) why = "signal";
  char last[64];
  int n = snprintf(last, sizeof last, "DONE %d %s\n", code, why);
  return write(1, last, n) != n;
}
