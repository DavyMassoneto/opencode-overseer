param(
  [Parameter(Mandatory = $true)][string]$PipeName,
  [Parameter(Mandatory = $true)][string]$Marker
)

$reader = $null
$client = New-Object System.IO.Pipes.NamedPipeClientStream(".", $PipeName, [System.IO.Pipes.PipeDirection]::InOut)
try {
  $client.Connect(60000)
  $reader = New-Object System.IO.StreamReader($client)
  $signal = $reader.ReadLine()
} finally {
  if ($null -ne $reader) {
    $reader.Dispose()
  }
  $client.Dispose()
}

Write-Output $Marker
exit 0
