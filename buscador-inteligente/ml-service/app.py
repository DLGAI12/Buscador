from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from transformers import pipeline, AutoTokenizer, AutoModel
import torch
import numpy as np
import asyncpg
import os
from datetime import datetime
import asyncio
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(
    title="Clasificador Zero-Shot con Cache",
    description="Servicio ML para clasificación de documentos académicos",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Variables globales
classifier = None
tokenizer = None
embedding_model = None
db_pool = None
carreras_cache = {}
cache_metadata = {"last_refresh": None, "total_carreras": 0, "refresh_count": 0}

CACHE_REFRESH_INTERVAL = int(os.getenv("CACHE_REFRESH_SECONDS", "300"))


@app.on_event("startup")
async def startup():
    global classifier, tokenizer, embedding_model, db_pool
    
    print("="*80)
    print("🚀 INICIANDO SERVICIO ML CON CACHE")
    print("="*80)
    
    # Conectar a PostgreSQL
    print("\n🔌 Conectando a PostgreSQL...")
    print("DATABASE_URL:", os.getenv("DATABASE_URL"))
    try:
        db_pool = await asyncpg.create_pool(
            os.getenv("DATABASE_URL"),
            min_size=5,
            max_size=20,
            command_timeout=60
        )
        print("✅ Conexión a BD establecida")
    except Exception as e:
        print(f"❌ Error conectando a BD: {e}")
        raise
    
    # Cargar carreras en cache
    await refresh_carreras_cache()
    
    # Cargar modelo Zero-Shot
    print("\n🔄 Cargando modelo Zero-Shot...")
    try:
        classifier = pipeline(
            "zero-shot-classification",
            model="joeddav/xlm-roberta-large-xnli",
            device=0 if torch.cuda.is_available() else -1
        )
        print("✅ Modelo Zero-Shot cargado")
    except Exception as e:
        print(f"❌ Error: {e}")
        raise
    
    # Cargar modelo de Embeddings
    print("\n🔄 Cargando modelo de Embeddings...")
    try:
        tokenizer = AutoTokenizer.from_pretrained(
            "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
        )
        embedding_model = AutoModel.from_pretrained(
            "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
        )
        
        if torch.cuda.is_available():
            embedding_model = embedding_model.cuda()
            print("✅ Embeddings cargado (GPU)")
        else:
            print("✅ Embeddings cargado (CPU)")
    except Exception as e:
        print(f"❌ Error: {e}")
        raise
    
    # Programar refresh automático
    asyncio.create_task(auto_refresh_cache())
    
    print("\n" + "="*80)
    print("✅ SERVICIO ML LISTO")
    print(f"📊 Carreras en cache: {cache_metadata['total_carreras']}")
    print(f"🔄 Auto-refresh cada: {CACHE_REFRESH_INTERVAL}s")
    print(f"🌐 GPU disponible: {torch.cuda.is_available()}")
    print("="*80 + "\n")


@app.on_event("shutdown")
async def shutdown():
    if db_pool:
        await db_pool.close()
        print("👋 Conexión a BD cerrada")


async def refresh_carreras_cache():
    global carreras_cache, cache_metadata
    
    print(f"\n🔄 Refrescando cache de carreras...")
    inicio = datetime.now()
    
    try:
        carreras = await db_pool.fetch("""
            SELECT 
                codigo,
                nombre,
                descripcion,
                "terminosTecnicos",
                "terminosIngles",
                "areasConocimiento"
            FROM carreras
            WHERE activa = true
            ORDER BY orden, nombre
        """)
        
        nuevo_cache = {}
        for c in carreras:
            nombre = c['nombre']
            terminos_es = c['terminosTecnicos'][:30] if c['terminosTecnicos'] else []
            descripcion_enriquecida = (
                f"{c['descripcion'][:500]} "
                f"Términos clave: {', '.join(terminos_es)}"
            )
            
            nuevo_cache[nombre] = {
                'codigo': c['codigo'],
                'descripcion': c['descripcion'],
                'descripcion_enriquecida': descripcion_enriquecida,
                'terminos_tecnicos': c['terminosTecnicos'] or [],
                'terminos_ingles': c['terminosIngles'] or [],
                'areas_conocimiento': c['areasConocimiento'] or []
            }
        
        carreras_cache = nuevo_cache
        cache_metadata['last_refresh'] = datetime.now()
        cache_metadata['total_carreras'] = len(carreras_cache)
        cache_metadata['refresh_count'] += 1
        
        duracion = (datetime.now() - inicio).total_seconds()
        
        print(f"✅ Cache actualizado en {duracion:.2f}s")
        print(f"   Carreras: {cache_metadata['total_carreras']}")
        print(f"   Refresh #: {cache_metadata['refresh_count']}")
        
    except Exception as e:
        print(f"❌ Error refrescando cache: {e}")
        raise


async def auto_refresh_cache():
    while True:
        await asyncio.sleep(CACHE_REFRESH_INTERVAL)
        print(f"\n⏰ Auto-refresh programado ({CACHE_REFRESH_INTERVAL}s)")
        await refresh_carreras_cache()


class ClasificarRequest(BaseModel):
    texto: str

class EmbeddingRequest(BaseModel):
    texto: str


@app.get("/")
async def root():
    return {
        "service": "Clasificador Zero-Shot",
        "version": "1.0.0",
        "status": "running",
        "carreras_cache": cache_metadata['total_carreras'],
        "last_refresh": cache_metadata['last_refresh'].isoformat() if cache_metadata['last_refresh'] else None,
        "refresh_count": cache_metadata['refresh_count'],
        "gpu_disponible": torch.cuda.is_available()
    }


@app.get("/health")
async def health():
    models_ok = all([classifier, tokenizer, embedding_model])
    db_ok = db_pool is not None
    cache_ok = len(carreras_cache) > 0
    
    return {
        "status": "ok" if (models_ok and db_ok and cache_ok) else "error",
        "models_loaded": models_ok,
        "database_connected": db_ok,
        "cache_loaded": cache_ok,
        "carreras": cache_metadata['total_carreras']
    }


@app.post("/clasificar")
async def clasificar(request: ClasificarRequest):
    if classifier is None:
        raise HTTPException(status_code=503, detail="Modelo no cargado")

    if len(carreras_cache) == 0:
        raise HTTPException(status_code=503, detail="Cache vacío")

    try:
        texto = request.texto[:1000]

        print(f"\n🔍 Clasificando: '{texto[:80]}...'")
        print(f"   Carreras en competencia: {len(carreras_cache)}")

        # 🔥 UNA SOLA LLAMADA AL MODELO
        labels = list(carreras_cache.keys())

        resultado = classifier(
            texto,
            candidate_labels=labels,
            hypothesis_template="Este texto trata sobre {}.",
            multi_label=False
        )

        # El modelo ya devuelve ordenado por score
        top3 = [
            {
                "carrera": resultado["labels"][i],
                "confianza": float(resultado["scores"][i])
            }
            for i in range(min(3, len(resultado["labels"])))
        ]

        carrera_predicha = resultado["labels"][0]
        confianza = float(resultado["scores"][0])

        print(f"✅ {carrera_predicha} ({confianza*100:.1f}%)")

        return {
            "carrera": carrera_predicha,
            "confianza": confianza,
            "top3": top3,
            "total_competidores": len(labels),
            "metodo": "single_pass_zero_shot"
        }

    except Exception as e:
        print(f"❌ Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/embedding")
async def generar_embedding(request: EmbeddingRequest):
    if embedding_model is None or tokenizer is None:
        raise HTTPException(status_code=503, detail="Modelo no cargado")
    
    try:
        texto = request.texto[:1000]
        
        inputs = tokenizer(
            texto,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            padding=True
        )
        
        if torch.cuda.is_available():
            inputs = {k: v.cuda() for k, v in inputs.items()}
        
        with torch.no_grad():
            outputs = embedding_model(**inputs)
            embedding = outputs.last_hidden_state.mean(dim=1).squeeze()
            
            if torch.cuda.is_available():
                embedding = embedding.cpu()
            
            embedding = embedding.numpy()
        
        return {
            "embedding": embedding.tolist(),
            "dimension": len(embedding)
        }
        
    except Exception as e:
        print(f"❌ Error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/carreras")
async def get_carreras():
    return {
        "carreras": list(carreras_cache.keys()),
        "total": len(carreras_cache),
        "desde_cache": True,
        "last_refresh": cache_metadata['last_refresh'].isoformat() if cache_metadata['last_refresh'] else None
    }


@app.post("/admin/refresh-cache")
async def force_refresh_cache():
    await refresh_carreras_cache()
    return {
        "status": "ok",
        "carreras": cache_metadata['total_carreras'],
        "last_refresh": cache_metadata['last_refresh'].isoformat()
    }


@app.get("/admin/cache-stats")
async def cache_stats():
    return {
        "total_carreras": cache_metadata['total_carreras'],
        "last_refresh": cache_metadata['last_refresh'].isoformat() if cache_metadata['last_refresh'] else None,
        "refresh_count": cache_metadata['refresh_count'],
        "auto_refresh_interval": CACHE_REFRESH_INTERVAL,
        "cache_size_kb": len(str(carreras_cache)) / 1024,
        "carreras_list": list(carreras_cache.keys())
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info"
    )