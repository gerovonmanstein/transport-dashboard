
import asyncio
import httpx
import os

OXIGRAPH_URL = "http://localhost:3030"

async def clean_and_check():
    async with httpx.AsyncClient() as client:
        print("Executing CLEAR ALL...")
        r = await client.post(
            f"{OXIGRAPH_URL}/update",
            data="CLEAR ALL",
            headers={"Content-Type": "application/sparql-update"}
        )
        print(f"CLEAR status: {r.status_code}")
        
        print("Checking count...")
        r = await client.post(
            f"{OXIGRAPH_URL}/query",
            data={"query": "SELECT (COUNT(?s) AS ?c) WHERE { ?s ?p ?o }"},
            headers={"Accept": "application/sparql-results+json"}
        )
        data = r.json()
        count = data["results"]["bindings"][0]["c"]["value"]
        print(f"Count after clear: {count}")
        
        if int(count) == 0:
            print("Database empty. Triggering reload...")
            # Trigger via API to reuse logic
            r = await client.post("http://localhost:8080/api/load-gtfs")
            print(f"Reload triggered: {r.status_code}")
        else:
            print("CLEAR FAILED!")

if __name__ == "__main__":
    asyncio.run(clean_and_check())
