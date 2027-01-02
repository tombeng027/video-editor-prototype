# Your first video on Windows

If you already extracted the source ZIP, continue below. Otherwise open
[Ube Studio releases](https://github.com/tombeng027/video-editor-prototype/releases)
and choose the version you want. Under **Assets**, select **Source code (zip)**. This is a source preview. There is no installer yet.
Use a short test clip you can share or replace. Setup downloads software from the internet.

## 1. Prepare Windows

1. Install **Node.js 24** using the [Windows installer](https://nodejs.org/en/download).
   Keep npm enabled. Open a new PowerShell window.
2. Install the project's [pnpm](https://pnpm.io/installation) version and
   [FFmpeg](https://ffmpeg.org/download.html) tools. Run one line at a time.
   Skip a tool if you already have the required version.

    ~~~powershell
    npm.cmd install --global pnpm@12.9.1
    winget install --id Gyan.FFmpeg --exact
    ~~~

3. Close and reopen PowerShell. Check each command prints a version.

    ~~~powershell
    node -v
    pnpm.cmd -v
    ffmpeg -version
    ffprobe -version
    ~~~

Expect Node 24.x, pnpm 12.9.1 and version information from **both** media tools.
If a command is missing, reopen your terminal after installation and check PATH.
If Windows Package Manager is missing, use the Windows builds linked from FFmpeg
and add the folder containing both executables to your user PATH.
Python, Ollama and Vision are unnecessary for standard editing.

## 2. Start the editor

Extract the ZIP into a short writable path such as C:\Dev\Ube. Open the
extracted folder containing **pnpm-workspace.yaml**. Type **powershell**
in File Explorer's address bar and press Enter. Stop on any error.

~~~powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd --filter @ve/desktop setup:electron
powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1
~~~

Only run scripts from a source you trust. The execution policy option applies
to that PowerShell process. For later launches from the same folder, use only
the last command. If Electron setup reports “os error 3”, extract into a shorter
path and repeat setup. Close other copies before restarting.

## 3. Make a cut

1. Choose **Create new project**. Check **Location** before creating.
   In **alpha.1**, choose a folder outside the extracted app, for example
   Documents\Ube Studio\Projects. The old default is inside the download.
   In **alpha.2**, **Settings → Storage** sets the default for future projects.
2. Under **Assets**, select **Import media** and choose a short video.
   Right-click the imported item and choose **Add to timeline**.
3. Press Play, pause inside the clip, select it and choose **Split**.
   Try Undo and Redo. Wait for **Autosaved**.
4. Choose **Export**, leave **Include MP4** enabled, check **Selected output**
   and choose **Start export**. Use **Show in folder** and play the MP4.
5. Close and relaunch. Open the recent project and check the cut remains.

## If something goes wrong

- Optional AI services can be offline during ordinary editing. In alpha.2, open **Service details** to see which tool needs attention.
- If importing or exporting fails, check FFprobe and FFmpeg again and restart
  the editor after correcting PATH. A successful check cannot guarantee that
  a particular media format will work.
- If a drive is missing, reconnect it or browse to another writable folder.
  Changing the default does not move existing projects.
- Before replacing an extraction, back up the entire project and referenced media,
  including any projects inside sample-projects. Extract updates separately and
  verify the project opens before deleting anything.
- [Report a problem](README.md#feedback-and-support) with the failed step and
  error code. Remove personal paths and private media details first.
