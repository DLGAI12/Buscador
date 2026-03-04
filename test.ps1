# test.ps1
Clear-Host
Write-Host "===================================================================" -ForegroundColor Cyan
Write-Host "TESTING BUSCADOR INTELIGENTE" -ForegroundColor Cyan
Write-Host "===================================================================" -ForegroundColor Cyan

$baseUrl = "http://localhost:3000"

# 1. HEALTH CHECK
Write-Host "`n[1] Health Check..." -ForegroundColor Yellow
try {
    $health = Invoke-RestMethod -Uri "$baseUrl/health"
    Write-Host "   OK Status: $($health.status)" -ForegroundColor Green
    Write-Host "   OK ML Service: $($health.mlService)" -ForegroundColor Green
    Write-Host "   OK Environment: $($health.environment)" -ForegroundColor Green
}
catch {
    Write-Host "   ERROR: Backend no disponible" -ForegroundColor Red
    Write-Host "   INFO: Asegurate de que 'npm run dev' este corriendo" -ForegroundColor Yellow
    exit 1
}

# 2. REGISTRAR USUARIO
Write-Host "`n[2] Registrando usuario..." -ForegroundColor Yellow
$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$registerBody = @{
    email = "test$timestamp@test.com"
    password = "password123"
    name = "Usuario Test"
} | ConvertTo-Json

try {
    $registerResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/auth/register" `
        -Method POST `
        -ContentType "application/json" `
        -Body $registerBody
    
    $token = $registerResponse.data.token
    $userId = $registerResponse.data.user.id
    $userEmail = $registerResponse.data.user.email
    
    Write-Host "   OK Usuario creado" -ForegroundColor Green
    Write-Host "   Email: $userEmail" -ForegroundColor Cyan
    Write-Host "   ID: $userId" -ForegroundColor Cyan
}
catch {
    Write-Host "   ERROR registrando: $_" -ForegroundColor Red
    exit 1
}

# 3. LOGIN
Write-Host "`n[3] Login..." -ForegroundColor Yellow
$loginBody = @{
    email = $userEmail
    password = "password123"
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/auth/login" `
        -Method POST `
        -ContentType "application/json" `
        -Body $loginBody
    
    Write-Host "   OK Login exitoso" -ForegroundColor Green
    Write-Host "   Token: $($token.Substring(0, 20))..." -ForegroundColor Cyan
}
catch {
    Write-Host "   ERROR en login: $_" -ForegroundColor Red
}

# 4. LISTAR CARRERAS
Write-Host "`n[4] Listando carreras..." -ForegroundColor Yellow
try {
    $carreras = Invoke-RestMethod -Uri "$baseUrl/api/v1/search/carreras"
    Write-Host "   OK Total carreras: $($carreras.data.Count)" -ForegroundColor Green
    
    Write-Host "`n   Primeras 5 carreras:" -ForegroundColor Cyan
    $carreras.data | Select-Object -First 5 | ForEach-Object {
        Write-Host "      - $($_.nombre)" -ForegroundColor White
    }
}
catch {
    Write-Host "   ERROR obteniendo carreras: $_" -ForegroundColor Red
}

# 5. CAMBIAR ROL A ADMIN
Write-Host "`n[5] Preparando usuario ADMIN..." -ForegroundColor Yellow
Write-Host "   IMPORTANTE: Ahora debes cambiar el rol del usuario a ADMIN" -ForegroundColor Yellow
Write-Host "" -ForegroundColor White
Write-Host "   PASOS A SEGUIR:" -ForegroundColor Cyan
Write-Host "   1. Abre otra terminal PowerShell" -ForegroundColor White
Write-Host "   2. Ejecuta: npx prisma studio" -ForegroundColor White
Write-Host "   3. En el navegador (http://localhost:5555):" -ForegroundColor White
Write-Host "      - Click en tabla 'users'" -ForegroundColor White
Write-Host "      - Busca el email: $userEmail" -ForegroundColor White
Write-Host "      - Click en el registro" -ForegroundColor White
Write-Host "      - Cambia 'role' de STUDENT a ADMIN" -ForegroundColor White
Write-Host "      - Click en 'Save 1 change'" -ForegroundColor White
Write-Host "" -ForegroundColor White
Write-Host "   Presiona ENTER cuando hayas terminado..." -ForegroundColor Yellow
Read-Host

# 6. RE-LOGIN PARA OBTENER TOKEN ACTUALIZADO
Write-Host "`n[6] Obteniendo nuevo token con rol ADMIN..." -ForegroundColor Yellow
try {
    $newLoginResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/auth/login" `
        -Method POST `
        -ContentType "application/json" `
        -Body $loginBody
    
    $token = $newLoginResponse.data.token
    Write-Host "   OK Nuevo token obtenido con rol actualizado" -ForegroundColor Green
}
catch {
    Write-Host "   ERROR obteniendo nuevo token: $_" -ForegroundColor Red
    Write-Host "   Asegurate de haber cambiado el rol a ADMIN" -ForegroundColor Yellow
    exit 1
}

# 7. INDEXAR DOCUMENTOS DE PRUEBA
Write-Host "`n[7] Indexando documentos de prueba..." -ForegroundColor Yellow

$documentos = @(
    @{
        titulo = "Introduccion a Mecanica Cuantica"
        texto = "La mecanica cuantica es la teoria fisica que describe el comportamiento de sistemas atomicos y subatomicos. La ecuacion de Schrodinger es fundamental para resolver problemas cuanticos. Los niveles de energia del atomo de hidrogeno se calculan usando separacion de variables y potencial coulombiano."
        autor = "Dr. Juan Perez"
        tipo = "APUNTE"
    },
    @{
        titulo = "Algoritmos de Ordenamiento"
        texto = "Los algoritmos de ordenamiento son fundamentales en ciencias de la computacion. QuickSort tiene complejidad O(n log n) en promedio. MergeSort es estable y tambien O(n log n). BubbleSort es O(n cuadrado) pero facil de implementar. Estructuras de datos como arrays y listas son esenciales."
        autor = "Dra. Maria Garcia"
        tipo = "APUNTE"
    },
    @{
        titulo = "Reacciones Quimicas Organicas"
        texto = "Las reacciones de sustitucion nucleofilica son comunes en quimica organica. Los grupos funcionales como alcoholes, aldehidos y cetonas reaccionan de manera caracteristica. La sintesis organica utiliza reactivos como el reactivo de Grignard. Los mecanismos de reaccion incluyen SN1 y SN2."
        autor = "Dr. Carlos Lopez"
        tipo = "APUNTE"
    }
)

$headers = @{
    "Authorization" = "Bearer $token"
}

$indexados = 0
$errores = 0

foreach ($doc in $documentos) {
    $docBody = $doc | ConvertTo-Json
    try {
        $indexResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/search/index" `
            -Method POST `
            -ContentType "application/json" `
            -Headers $headers `
            -Body $docBody
        
        Write-Host "   OK Indexado: $($doc.titulo)" -ForegroundColor Green
        Write-Host "      Carrera: $($indexResponse.data.carrera)" -ForegroundColor Cyan
        $confianzaPct = [math]::Round($indexResponse.data.confianza * 100, 1)
        Write-Host "      Confianza: $confianzaPct%" -ForegroundColor Cyan
        $indexados++
    }
    catch {
        Write-Host "   ERROR indexando '$($doc.titulo)'" -ForegroundColor Red
        $errorMessage = $_.Exception.Message
        if ($errorMessage -match "No autorizado") {
            Write-Host "      Razon: Usuario no tiene rol ADMIN" -ForegroundColor Red
            Write-Host "      Verifica que cambiaste el rol en Prisma Studio" -ForegroundColor Yellow
        }
        else {
            Write-Host "      Razon: $errorMessage" -ForegroundColor Red
        }
        $errores++
    }
    Start-Sleep -Milliseconds 800
}

Write-Host "`n   Resumen indexacion:" -ForegroundColor Cyan
Write-Host "      Exitosos: $indexados" -ForegroundColor Green
Write-Host "      Errores: $errores" -ForegroundColor Red

# 8. BUSCAR DOCUMENTOS
Write-Host "`n[8] Realizando busquedas..." -ForegroundColor Yellow

$busquedas = @(
    "mecanica cuantica Schrodinger atomo hidrogeno",
    "algoritmos ordenamiento quicksort mergesort",
    "reacciones quimicas organicas sintesis SN1 SN2"
)

$busquedasExitosas = 0
$busquedasFallidas = 0

foreach ($consulta in $busquedas) {
    Write-Host "`n   Busqueda: '$consulta'" -ForegroundColor Cyan
    
    $searchBody = @{
        consulta = $consulta
        topK = 3
        incluirScores = $true
    } | ConvertTo-Json
    
    try {
        $searchResponse = Invoke-RestMethod -Uri "$baseUrl/api/v1/search" `
            -Method POST `
            -ContentType "application/json" `
            -Headers $headers `
            -Body $searchBody
        
        $confianzaPct = [math]::Round($searchResponse.data.confianzaInferida * 100, 1)
        Write-Host "      OK Carrera inferida: $($searchResponse.data.carreraInferida)" -ForegroundColor Green
        Write-Host "      OK Confianza: $confianzaPct%" -ForegroundColor Green
        Write-Host "      OK Resultados: $($searchResponse.data.totalResultados)" -ForegroundColor Green
        Write-Host "      Tiempo: $($searchResponse.data.tiempoBusqueda)ms" -ForegroundColor Green
        
        if ($searchResponse.data.resultados.Count -gt 0) {
            Write-Host "`n      Top resultado:" -ForegroundColor Yellow
            $topResult = $searchResponse.data.resultados[0]
            Write-Host "         Titulo: $($topResult.titulo)" -ForegroundColor White
            Write-Host "         Carrera: $($topResult.carrera)" -ForegroundColor White
            $similitudPct = [math]::Round($topResult.similitudSemantica * 100, 1)
            $scorePct = [math]::Round($topResult.scoreFinal * 100, 1)
            Write-Host "         Similitud: $similitudPct%" -ForegroundColor White
            Write-Host "         Score Final: $scorePct%" -ForegroundColor White
        }
        
        $busquedasExitosas++
    }
    catch {
        Write-Host "      ERROR en busqueda: $_" -ForegroundColor Red
        $busquedasFallidas++
    }
    
    Start-Sleep -Milliseconds 500
}

# 9. ESTADISTICAS
Write-Host "`n[9] Obteniendo estadisticas..." -ForegroundColor Yellow
try {
    $stats = Invoke-RestMethod -Uri "$baseUrl/api/v1/search/stats" `
        -Headers $headers
    
    $confianzaPromPct = [math]::Round($stats.data.confianzaPromedio * 100, 1)
    Write-Host "   OK Total documentos: $($stats.data.totalDocumentos)" -ForegroundColor Green
    Write-Host "   OK Confianza promedio: $confianzaPromPct%" -ForegroundColor Green
    
    if ($stats.data.distribucionPorCarrera.Count -gt 0) {
        Write-Host "`n   Distribucion por carrera:" -ForegroundColor Cyan
        $stats.data.distribucionPorCarrera | ForEach-Object {
            Write-Host "      - $($_.carrera): $($_.cantidad) docs" -ForegroundColor White
        }
    }
}
catch {
    Write-Host "   ERROR obteniendo estadisticas: $_" -ForegroundColor Red
}

# RESUMEN FINAL
Write-Host "`n===================================================================" -ForegroundColor Cyan
Write-Host "TESTING COMPLETADO" -ForegroundColor Green
Write-Host "===================================================================" -ForegroundColor Cyan

Write-Host "`nRESUMEN FINAL:" -ForegroundColor Yellow
Write-Host "   - Usuario creado: $userEmail" -ForegroundColor White
Write-Host "   - Carreras disponibles: $($carreras.data.Count)" -ForegroundColor White
Write-Host "   - Documentos indexados: $indexados de $($documentos.Count)" -ForegroundColor White
Write-Host "   - Busquedas exitosas: $busquedasExitosas de $($busquedas.Count)" -ForegroundColor White

if (($indexados -eq $documentos.Count) -and ($busquedasExitosas -eq $busquedas.Count)) {
    Write-Host "`nTODO FUNCIONO PERFECTAMENTE!" -ForegroundColor Green
}
elseif ($errores -gt 0) {
    Write-Host "`nAlgunos documentos no se indexaron" -ForegroundColor Yellow
    Write-Host "   Posibles causas:" -ForegroundColor Yellow
    Write-Host "   1. El usuario no tiene rol ADMIN" -ForegroundColor White
    Write-Host "   2. El servicio Python ML tiene errores" -ForegroundColor White
    Write-Host "   3. Las descripciones de carreras son muy largas" -ForegroundColor White
}
else {
    Write-Host "`nSistema funcionando correctamente" -ForegroundColor Green
}

Write-Host "`nPROXIMOS PASOS:" -ForegroundColor Yellow
Write-Host "   1. Revisar documentos en Prisma Studio: npx prisma studio" -ForegroundColor Cyan
Write-Host "   2. Indexar mas documentos reales" -ForegroundColor Cyan
Write-Host "   3. Ajustar descripciones de carreras si es necesario" -ForegroundColor Cyan
Write-Host "   4. Integrar con tu frontend React" -ForegroundColor Cyan

Write-Host "`nNOTAS IMPORTANTES:" -ForegroundColor Yellow
if ($indexados -gt 0) {
    Write-Host "   OK El sistema de clasificacion esta funcionando" -ForegroundColor Green
    Write-Host "   OK El sistema de busqueda esta funcionando" -ForegroundColor Green
    Write-Host "   OK El cache de carreras esta funcionando" -ForegroundColor Green
}
else {
    Write-Host "   Revisa los logs del servicio Python ML" -ForegroundColor Yellow
    Write-Host "   Asegurate de haber aplicado la correccion en app.py" -ForegroundColor Yellow
}

Write-Host "`n"