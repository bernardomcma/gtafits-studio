Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
cmdPath = fso.BuildPath(appDir, "GTA Fits Studio.cmd")
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run """" & cmdPath & """", 0, False
