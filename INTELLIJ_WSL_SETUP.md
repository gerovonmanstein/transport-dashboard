# Running in IntelliJ IDEA with WSL

## Step 1: Open the Project in IntelliJ

1. **Open IntelliJ IDEA**
2. **File → Open**
3. Navigate to: `C:\Users\konst\IdeaProjects\inhn0021`
4. Select the **`server`** folder (or the entire project)
5. Click **OK**

IntelliJ will detect it's a Maven project and start importing.

## Step 2: Wait for Maven Import

- IntelliJ will show "Maven projects need to be imported" at the bottom
- Click **"Import Maven Project"** or wait for auto-import
- Wait for dependencies to download (progress bar in bottom-right)

## Step 3: Configure WSL (if needed)

IntelliJ should automatically detect WSL, but to verify:

1. **File → Settings** (or `Ctrl+Alt+S`)
2. **Build, Execution, Deployment → Toolchains**
3. Check that Java is detected (should show Java from WSL)
4. If not, add it manually:
   - Click **+** → **JDK**
   - Path: `\\wsl$\Ubuntu\usr\lib\jvm\java-*-openjdk-amd64` (or your Java path in WSL)

## Step 4: Run the Application

### Method 1: Run from Main Class (Easiest)

1. Navigate to: `server/src/main/java/com/transport/server/Application.java`
2. Right-click on the file or the class name
3. Select **"Run 'Application.main()'"**
4. IntelliJ will start the Spring Boot server

### Method 2: Create Run Configuration

1. **Run → Edit Configurations...**
2. Click **+** → **Application**
3. Configure:
   - **Name:** `Transport Server`
   - **Main class:** `com.transport.server.Application`
   - **Working directory:** `$PROJECT_DIR$/server`
   - **Use classpath of module:** `server`
4. Click **OK**
5. Click the green play button or press `Shift+F10`

## Step 5: Verify It's Running

1. Check the **Run** tab at the bottom
2. You should see:
   ```
   Started Application in X.XXX seconds
   Transport Server started successfully!
   ```
3. Open browser: http://localhost:8080/api/health
4. Should return: `{"status":"healthy","service":"transport-server"}`

## Troubleshooting

### "Cannot find Java"
- **File → Project Structure** (`Ctrl+Alt+Shift+S`)
- **Project → SDK:** Select your Java 17+ SDK
- If missing, add it from WSL path

### "Maven dependencies not found"
- Right-click on `pom.xml` → **Maven → Reload Project**
- Or: **View → Tool Windows → Maven** → Click refresh icon

### "Port 8080 already in use"
- Stop any running server instances
- Or change port in `server/src/main/resources/application.properties`:
  ```
  server.port=8081
  ```

### "Class not found" or compilation errors
- **Build → Rebuild Project**
- Check that `server` module is marked as a Maven module

## Running Multiple Modules

If you want to run both `server` and potentially use `kg-pipeline`:

1. **File → Project Structure** (`Ctrl+Alt+Shift+S`)
2. **Modules** → Click **+** → **Import Module**
3. Select `kg-pipeline/pom.xml`
4. Click **OK** → **Import Maven Project**

## Quick Access URLs

Once running:
- **Dashboard:** http://localhost:3000
- **Server API:** http://localhost:8080/api/health
- **Fuseki:** http://localhost:3030

## Tips

- **Auto-import:** IntelliJ can auto-import Maven changes (check bottom-right notification)
- **Run with coverage:** Right-click → **Run 'Application' with Coverage**
- **Debug mode:** Right-click → **Debug 'Application'** (sets breakpoints)

---

**That's it!** IntelliJ will handle all the dependencies and run the server properly, avoiding the command-line logging issues.

