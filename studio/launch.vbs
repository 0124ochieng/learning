' Opens the studio: starts the server silently if it isn't running,
' waits until it answers, then opens it in its own app window.
' The server stops by itself a few minutes after the window closes.
Option Explicit
Dim sh, fso, root, url, i, chrome
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
url = "http://127.0.0.1:4600/"

Function Up()
  Dim x
  On Error Resume Next
  Set x = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  x.setTimeouts 1000, 1000, 1000, 1000
  x.Open "GET", url & "api/state", False
  x.Send
  Up = (Err.Number = 0 And x.Status = 200)
  On Error GoTo 0
End Function

If Not Up() Then
  sh.CurrentDirectory = root
  sh.Run "cmd /c node studio\server.mjs > studio\server.log 2>&1", 0, False
  For i = 1 To 40
    WScript.Sleep 250
    If Up() Then Exit For
  Next
End If

chrome = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Google\Chrome\Application\chrome.exe"
If fso.FileExists(chrome) Then
  sh.Run """" & chrome & """ --app=" & url & " --start-maximized", 1, False
Else
  sh.Run url, 1, False
End If
