/* man ページ（Ubuntu と同じく英語）。教材で使うコマンドの分だけ。
   書式: 1行目に NAME の説明、そのあとに本文（SYNOPSIS / DESCRIPTION / OPTIONS …）。
   足すときは、この表に1つ足すだけで man / whatis / apropos に出る。 */
export interface ManPage {
  name: string;
  section: number;
  summary: string;
  body: string;
}

const page = (name: string, section: number, summary: string, body: string): ManPage => ({ name, section, summary, body });

export const MANPAGES: ManPage[] = [
  page('ls', 1, 'list directory contents', `SYNOPSIS
       ls [OPTION]... [FILE]...

DESCRIPTION
       List information about the FILEs (the current directory by default).
       Sort entries alphabetically if none of -cftuvSUX nor --sort is specified.

       -a, --all
              do not ignore entries starting with .

       -A, --almost-all
              do not list implied . and ..

       -d, --directory
              list directories themselves, not their contents

       -F, --classify
              append indicator (one of */=>@|) to entries

       -h, --human-readable
              with -l and -s, print sizes like 1K 234M 2G etc.

       -i, --inode
              print the index number of each file

       -l     use a long listing format

       -r, --reverse
              reverse order while sorting

       -R, --recursive
              list subdirectories recursively

       -S     sort by file size, largest first

       -t     sort by time, newest first`),
  page('cp', 1, 'copy files and directories', `SYNOPSIS
       cp [OPTION]... SOURCE DEST
       cp [OPTION]... SOURCE... DIRECTORY

DESCRIPTION
       Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.

       -i, --interactive
              prompt before overwrite

       -p     same as --preserve=mode,ownership,timestamps

       -r, -R, --recursive
              copy directories recursively`),
  page('mv', 1, 'move (rename) files', `SYNOPSIS
       mv [OPTION]... SOURCE DEST
       mv [OPTION]... SOURCE... DIRECTORY

DESCRIPTION
       Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.

       -i, --interactive
              prompt before overwrite

       -n, --no-clobber
              do not overwrite an existing file`),
  page('rm', 1, 'remove files or directories', `SYNOPSIS
       rm [OPTION]... [FILE]...

DESCRIPTION
       rm removes each specified file.  By default, it does not remove directories.

       -f, --force
              ignore nonexistent files and arguments, never prompt

       -i     prompt before every removal

       -r, -R, --recursive
              remove directories and their contents recursively

       Note that if you use rm to remove a file, it might be possible to
       recover some of its contents, given sufficient expertise and/or time.
       (It usually is not.)`),
  page('mkdir', 1, 'make directories', `SYNOPSIS
       mkdir [OPTION]... DIRECTORY...

DESCRIPTION
       Create the DIRECTORY(ies), if they do not already exist.

       -m, --mode=MODE
              set file mode (as in chmod), not a=rwx - umask

       -p, --parents
              no error if existing, make parent directories as needed`),
  page('cat', 1, 'concatenate files and print on the standard output', `SYNOPSIS
       cat [OPTION]... [FILE]...

DESCRIPTION
       Concatenate FILE(s) to standard output.

       -n, --number
              number all output lines`),
  page('less', 1, 'opposite of more', `SYNOPSIS
       less [options] [file]...

DESCRIPTION
       Less is a program similar to more, but which allows backward movement
       in the file as well as forward movement.

COMMANDS
       SPACE  Scroll forward one window.
       b      Scroll backward one window.
       /pattern
              Search forward in the file for the next line containing the pattern.
       n      Repeat previous search.
       q      Exit.`),
  page('grep', 1, 'print lines that match patterns', `SYNOPSIS
       grep [OPTION...] PATTERNS [FILE...]

DESCRIPTION
       grep searches for PATTERNS in each FILE and prints each line that
       matches a pattern.

       -i, --ignore-case
              Ignore case distinctions in patterns and input data.

       -v, --invert-match
              Invert the sense of matching, to select non-matching lines.

       -n, --line-number
              Prefix each line of output with the 1-based line number.

       -c, --count
              Print a count of matching lines for each input file.

       -r, --recursive
              Read all files under each directory, recursively.`),
  page('chmod', 1, 'change file mode bits', `SYNOPSIS
       chmod [OPTION]... MODE[,MODE]... FILE...
       chmod [OPTION]... OCTAL-MODE FILE...

DESCRIPTION
       The format of a symbolic mode is [ugoa...][[-+=][perms...]...], where
       perms is either zero or more letters from the set rwxXst.

       A numeric mode is from one to four octal digits (0-7), derived by
       adding up the bits with values 4, 2, and 1.

       -R, --recursive
              change files and directories recursively`),
  page('chown', 1, 'change file owner and group', `SYNOPSIS
       chown [OPTION]... [OWNER][:[GROUP]] FILE...

DESCRIPTION
       chown changes the user and/or group ownership of each given file.

       -R, --recursive
              operate on files and directories recursively`),
  page('man', 1, 'an interface to the system reference manuals', `SYNOPSIS
       man [man options] [[section] page ...] ...
       man -k [apropos options] regexp ...
       man -f [whatis options] page ...

DESCRIPTION
       man is the system's manual pager.  The table below shows the section
       numbers of the manual followed by the types of pages they contain.

       1   Executable programs or shell commands
       5   File formats and conventions, e.g. /etc/passwd
       8   System administration commands (usually only for root)

       -k     Search the short manual page descriptions for keywords.
       -f     Equivalent to whatis.`),
  page('passwd', 1, 'change user password', `SYNOPSIS
       passwd [options] [LOGIN]

DESCRIPTION
       The passwd command changes passwords for user accounts. A normal user
       may only change the password for their own account, while the
       superuser may change the password for any account.

       -d, --delete
              Delete a user's password (make it empty).

       -l, --lock
              Lock the password of the named account.

       -S, --status
              Display account status information.

       -u, --unlock
              Unlock the password of the named account.`),
  page('passwd', 5, 'the password file', `DESCRIPTION
       /etc/passwd contains one line for each user account, with seven fields
       delimited by colons (":"). These fields are:

       •   login name
       •   optional encrypted password
       •   numerical user ID
       •   numerical group ID
       •   user name or comment field
       •   user home directory
       •   optional user command interpreter

       If the password field is a lower-case "x", then the encrypted password
       is actually stored in the shadow(5) file instead.`),
  page('ps', 1, 'report a snapshot of the current processes', `SYNOPSIS
       ps [options]

DESCRIPTION
       ps displays information about a selection of the active processes.

       To see every process on the system using standard syntax:
          ps -e
          ps -ef

       To see every process on the system using BSD syntax:
          ps aux

       --sort spec
              Specify sorting order, e.g. ps aux --sort=-%cpu`),
  page('kill', 1, 'send a signal to a process', `SYNOPSIS
       kill [-signal|-s signal] pid...
       kill -l [signal]

DESCRIPTION
       The default signal for kill is TERM.  Use -l to list available signals.
       Particularly useful signals include HUP, INT, KILL, STOP, CONT, and 0.

       KILL (9) cannot be caught or ignored.`),
  page('systemctl', 1, 'Control the systemd system and service manager', `SYNOPSIS
       systemctl [OPTIONS...] COMMAND [UNIT...]

DESCRIPTION
       systemctl may be used to introspect and control the state of the
       "systemd" system and service manager.

COMMANDS
       status [PATTERN...]   Show runtime status of one or more units.
       start UNIT...         Start (activate) one or more units.
       stop UNIT...          Stop (deactivate) one or more units.
       restart UNIT...       Stop and then start one or more units.
       enable UNIT...        Enable one or more units (start at boot).
       disable UNIT...       Disable one or more units.
       is-active UNIT...     Check whether units are active.
       is-enabled UNIT...    Check whether unit files are enabled.`),
  page('crontab', 1, 'maintain crontab files for individual users', `SYNOPSIS
       crontab [ -u user ] file
       crontab [ -u user ] { -l | -r | -e }

DESCRIPTION
       crontab is the program used to install a crontab table file, remove or
       list the existing tables used to serve the cron(8) daemon.

       -l     Display the current crontab.
       -r     Remove the current crontab.
       -e     Edit the current crontab using the editor.`),
  page('crontab', 5, 'tables for driving cron', `DESCRIPTION
       Each line has five time and date fields, followed by a command:

              field          allowed values
              -----          --------------
              minute         0-59
              hour           0-23
              day of month   1-31
              month          1-12 (or names)
              day of week    0-7 (0 or 7 is Sunday, or use names)

       A field may contain an asterisk (*), which always stands for
       "first-last".  Step values can be used in conjunction with ranges:
       "*/10" in the minute field means every ten minutes.

EXAMPLE
       # run five minutes after midnight, every day
       5 0 * * *       $HOME/bin/daily.job >> $HOME/tmp/out 2>&1`),
  page('find', 1, 'search for files in a directory hierarchy', `SYNOPSIS
       find [starting-point...] [expression]

DESCRIPTION
       find searches the directory tree rooted at each given starting-point.

       -name pattern
              Base of file name matches shell pattern pattern.

       -type c
              File is of type c: d (directory), f (regular file), l (symbolic link).

       -size n[cwbkMG]
              File uses less than, more than or exactly n units of space.`),
  page('tar', 1, 'an archiving utility', `SYNOPSIS
       tar -c [-f ARCHIVE] [OPTIONS] [FILE...]
       tar -x [-f ARCHIVE] [OPTIONS] [MEMBER...]
       tar -t [-f ARCHIVE] [OPTIONS] [MEMBER...]

DESCRIPTION
       -c     Create a new archive.
       -x     Extract files from an archive.
       -t     List the contents of an archive.
       -f ARCHIVE
              Use archive file ARCHIVE.
       -z     Filter the archive through gzip.
       -v     Verbosely list files processed.`),
  page('sudo', 8, 'execute a command as another user', `SYNOPSIS
       sudo [-u user] command [arg ...]
       sudo -i | -s

DESCRIPTION
       sudo allows a permitted user to execute a command as the superuser or
       another user, as specified by the security policy (/etc/sudoers).

       -i     Run the shell specified by the target user's password database
              entry as a login shell.
       -l     List the allowed commands for the invoking user.
       -u user
              Run the command as a user other than the default target user
              (usually root).`),
];

/* bash の組み込みコマンドの help */
export const BUILTIN_HELP: Record<string, string> = {
  cd: 'cd: cd [-L|[-P [-e]] [-@]] [dir]\n    Change the shell working directory.\n\n    Change the current directory to DIR.  The default DIR is the value of the\n    HOME shell variable.  If DIR is "-", it is converted to $OLDPWD.',
  echo: 'echo: echo [-neE] [arg ...]\n    Write arguments to the standard output.\n\n    Options:\n      -n\tdo not append a newline\n      -e\tenable interpretation of the following backslash escapes',
  export: 'export: export [-fn] [name[=value] ...] or export -p\n    Set export attribute for shell variables.\n\n    Marks each NAME for automatic export to the environment of subsequently\n    executed commands.',
  alias: 'alias: alias [-p] [name[=value] ... ]\n    Define or display aliases.\n\n    Without arguments, `alias\' prints the list of aliases in the reusable\n    form `alias NAME=VALUE\' on standard output.',
  history: 'history: history [-c] [-d offset] [n]\n    Display or manipulate the history list.\n\n    Display the history list with line numbers.',
  pwd: 'pwd: pwd [-LP]\n    Print the name of the current working directory.',
  type: 'type: type [-afptP] name [name ...]\n    Display information about command type.\n\n    For each NAME, indicate how it would be interpreted if used as a\n    command name.',
  umask: 'umask: umask [-p] [-S] [mode]\n    Display or set file mode mask.\n\n    Sets the user file-creation mask to MODE.  If MODE is omitted, prints\n    the current value of the mask.',
  exit: 'exit: exit [n]\n    Exit the shell.\n\n    Exits the shell with a status of N.  If N is omitted, the exit status\n    is that of the last command executed.',
  source: 'source: source filename [arguments]\n    Execute commands from a file in the current shell.',
  read: 'read: read [-rs] [-p prompt] [name ...]\n    Read a line from the standard input and split it into fields.\n\n    The line is split into fields as with word splitting, and the first word\n    is assigned to the first NAME, the second word to the second NAME, and so\n    on, with any leftover words assigned to the last NAME.  If no NAMEs are\n    supplied, the line read is stored in the REPLY variable.\n\n    Options:\n      -p prompt\toutput the string PROMPT without a trailing newline before\n    \t\tattempting to read\n      -r\tdo not allow backslashes to escape any characters\n      -s\tdo not echo input coming from a terminal\n\n    Exit Status:\n    The return code is zero, unless end-of-file is encountered.',
  shift: 'shift: shift [n]\n    Shift positional parameters.\n\n    Rename the positional parameters $N+1,$N+2 ... to $1,$2 ...  If N is\n    not given, it is assumed to be 1.',
  local: 'local: local [name[=value] ...]\n    Define local variables.\n\n    Create a local variable called NAME, and give it VALUE.  Local variables\n    can only be used within a function; they are visible only to the function\n    where they are defined and its children.',
  test: 'test: test [expr]\n    Evaluate conditional expression.\n\n    Exits with a status of 0 (true) or 1 (false) depending on\n    the evaluation of EXPR.\n\n    File operators:\n      -d FILE        True if file is a directory.\n      -e FILE        True if file exists.\n      -f FILE        True if file exists and is a regular file.\n      -r FILE        True if file is readable by you.\n      -s FILE        True if file exists and is not empty.\n      -w FILE        True if the file is writable by you.\n      -x FILE        True if the file is executable by you.\n\n    String operators:\n      -z STRING      True if string is empty.\n      -n STRING      True if string is not empty.\n      STRING1 = STRING2\n                     True if the strings are equal.\n      STRING1 != STRING2\n                     True if the strings are not equal.\n\n    Other operators:\n      ! EXPR         True if expr is false.\n      EXPR1 -a EXPR2 True if both expr1 AND expr2 are true.\n      EXPR1 -o EXPR2 True if either expr1 OR expr2 is true.\n      arg1 OP arg2   Arithmetic tests.  OP is one of -eq, -ne,\n                     -lt, -le, -gt, or -ge.',
  '[': '[: [ arg... ]\n    Evaluate conditional expression.\n\n    This is a synonym for the "test" builtin, but the last argument must\n    be a literal `]\', to match the opening `[\'.',
  if: 'if: if COMMANDS; then COMMANDS; [ elif COMMANDS; then COMMANDS; ]... [ else COMMANDS; ] fi\n    Execute commands based on conditional.\n\n    The `if COMMANDS\' list is executed.  If its exit status is zero, then the\n    `then COMMANDS\' list is executed.  Otherwise, each `elif COMMANDS\' list is\n    executed in turn, and if its exit status is zero, the corresponding\n    `then COMMANDS\' list is executed and the if command completes.  Otherwise,\n    the `else COMMANDS\' list is executed, if present.',
  for: 'for: for NAME [in WORDS ... ] ; do COMMANDS; done\n    Execute commands for each member in a list.\n\n    The `for\' loop executes a sequence of commands for each member in a\n    list of items.  If `in WORDS ...;\' is not present, then `in "$@"\' is\n    assumed.  For each element in WORDS, NAME is set to that element, and\n    the COMMANDS are executed.',
  while: 'while: while COMMANDS; do COMMANDS-2; done\n    Execute commands as long as a test succeeds.\n\n    Expand and execute COMMANDS-2 as long as the final command in COMMANDS has\n    an exit status of zero.',
  case: 'case: case WORD in [PATTERN [| PATTERN]...) COMMANDS ;;]... esac\n    Execute commands based on pattern matching.\n\n    Selectively execute COMMANDS based upon WORD matching PATTERN.  The\n    `|\' is used to separate multiple patterns.',
};
