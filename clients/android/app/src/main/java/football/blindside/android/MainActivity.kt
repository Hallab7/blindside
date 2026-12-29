package football.blindside.android

import android.net.Uri
import android.os.Bundle
import android.widget.MediaController
import android.widget.VideoView
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

@Composable
private fun OutboundCapture(store:Notebook,id:String,start:(Uri)->Unit){
    Button(enabled=!store.busy,onClick={try{start(store.captureUri(id))}catch(e:Exception){store.message="Camera unavailable. Choose a video from Files."}}){Text("Record training video")}
    TextButton(enabled=!store.busy,onClick={store.perform {store.finishCapture(id)}}){Text("Resume saved camera footage")}
}

class MainActivity : ComponentActivity() {
    private val notebook: Notebook by viewModels()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = Color(0xFFB5A7FF), onPrimary = Color.Black,
                    primaryContainer = Color(0xFF6142FF), onPrimaryContainer = Color.White,
                    secondary = Color(0xFFD8A0DF), background = Color.Black, onBackground = Color.White,
                    surface = Color(0xFF141414), onSurface = Color.White,
                    surfaceVariant = Color(0xFF242424), onSurfaceVariant = Color(0xFFBEBEBE),
                    outline = Color(0xFF838383)
                ),
                shapes = Shapes(
                    small = RoundedCornerShape(10.dp), medium = RoundedCornerShape(12.dp),
                    large = RoundedCornerShape(16.dp)
                )
            ) {
                Surface(color = MaterialTheme.colorScheme.background, contentColor = Color.White) {
                    NotebookScreen(notebook)
                }
            }
        }
    }
}

@Composable
private fun NotebookScreen(store: Notebook) {
    var address by rememberSaveable { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var training by rememberSaveable(store.token != null) { mutableStateOf(false) }
    androidx.activity.compose.BackHandler(enabled=training) {training=false}
    val record = store.selected
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).safeDrawingPadding()
        .verticalScroll(rememberScrollState()).padding(24.dp),verticalArrangement=Arrangement.spacedBy(16.dp)) {
        Text("Blindside",style=MaterialTheme.typography.headlineLarge)
        if (store.token == null) {
            Column(
                Modifier.widthIn(max = 400.dp).fillMaxWidth().align(Alignment.CenterHorizontally).padding(vertical = 32.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text("Your football notebook", style = MaterialTheme.typography.headlineMedium)
                val buttonColors = ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.primaryContainer, contentColor = Color.White
                )
                if (store.challenge.isEmpty()) {
                    OutlinedTextField(address, { address = it }, modifier = Modifier.fillMaxWidth(), label = { Text("Email address") }, singleLine = true)
                    Button(
                        modifier = Modifier.fillMaxWidth(), colors = buttonColors,
                        onClick = { store.perform { store.begin(address) } }, enabled = !store.busy && address.isNotBlank()
                    ) { Text("Get sign-in code") }
                } else {
                    OutlinedTextField(code, { code = it }, modifier = Modifier.fillMaxWidth(), label = { Text("Sign-in code") }, singleLine = true)
                    Button(
                        modifier = Modifier.fillMaxWidth(), colors = buttonColors,
                        onClick = { store.perform { store.confirm(code); code = "" } }, enabled = !store.busy && code.isNotBlank()
                    ) { Text("Open my sessions") }
                    TextButton(onClick = { store.challenge = ""; code = "" }) { Text("Use another address") }
                }
            }
        } else if(training) { NativeTraining(store){training=false} } else if (record == null) {
            OutlinedButton(onClick={training=true}){Text("Decisions and field practice")}
            Text(store.email)
            TeamRoster(store)
            var switcher by remember { mutableStateOf(false) }
            var creatingTeam by remember { mutableStateOf(false) }
            var teamName by remember { mutableStateOf("") }
            Box {
                OutlinedButton(onClick={switcher=true}) {Text(store.space?.optString("name") ?: "Personal notebook")}
                DropdownMenu(expanded=switcher,onDismissRequest={switcher=false}) {
                    store.spaces.forEach { option ->
                        DropdownMenuItem(text={Text(option.getString("name"))},onClick={store.switchSpace(option);switcher=false})
                    }
                    DropdownMenuItem(text={Text("New team workspace")},onClick={creatingTeam=true;switcher=false})
                }
            }
            if (creatingTeam) {
                OutlinedTextField(teamName,{teamName=it},label={Text("Team name")},singleLine=true)
                Button(onClick={store.perform {store.createTeam(teamName);creatingTeam=false;teamName=""}},enabled=teamName.isNotBlank() && !store.busy) {Text("Create team")}
                TextButton(onClick={creatingTeam=false}) {Text("Cancel")}
            }
            if (store.space?.optString("kind") == "team") {
                Text(store.space?.getString("name").orEmpty(),style=MaterialTheme.typography.headlineMedium)
                Text("Your role: " + store.space?.getString("role"))
                Text("Team footage requires a separate recording grant.")
            } else {
            Text("Your sessions",style=MaterialTheme.typography.headlineMedium)
            OutlinedTextField(store.title,store::setDraft,label={Text("Session title")},singleLine=true)
            Button(onClick={store.perform {store.create()}},enabled=!store.busy && store.title.isNotBlank()) {Text("Create session")}
            for (session in store.sessions) {
                OutlinedButton(onClick={store.perform {store.open(session.getString("id"))}},enabled=!store.busy) {
                    Text(session.getJSONObject("draft").getString("title"))
                }
            }
            }
            TextButton(onClick={store.perform {store.refresh()}},enabled=!store.busy) {Text("Refresh library")}
            TextButton(onClick={store.perform {store.signOut()}},enabled=!store.busy) {Text("Sign out")}
        } else {
            val id=record.getString("id")
            var consent by rememberSaveable(id) { mutableStateOf(false) }
            val picker=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) {uri->
                if(uri!=null && consent) store.perform {store.upload(uri)}
            }
            TextButton(onClick={store.source=null;store.selected=null},enabled=!store.busy) {Text("Back to sessions")}
            Text(record.getJSONObject("draft").getString("title"),style=MaterialTheme.typography.headlineMedium)
            Text("Private session")
            for ((index,item) in record.getJSONArray("sources").objects().withIndex()) {
                TextButton(onClick={store.source=item.getString("id")}) {Text("Recording " + (index+1))}
            }
            val capture=rememberLauncherForActivityResult(ActivityResultContracts.CaptureVideo()){ ok -> if(ok) store.perform {store.finishCapture(id)} }
            if(consent){OutboundCapture(store,id){capture.launch(it)}}
            val source=store.source
            if(source!=null)PublishDecision(store,source)
            if (source!=null) key(source) {
                var player by remember {mutableStateOf<VideoView?>(null)}
                val notes=record.getJSONObject("draft").optJSONArray("playbackNotes")?.objects().orEmpty().filter {it.getString("sourceId")==source}
                AndroidView(modifier=Modifier.fillMaxWidth().aspectRatio(16f/9f),factory={context->
                    VideoView(context).also {view->
                        player=view
                        view.setMediaController(MediaController(context).apply {setAnchorView(view)})
                        view.setOnPreparedListener {view.seekTo(((notes.lastOrNull()?.getLong("playbackUs") ?: 0L)/1000).toInt())}
                        view.setVideoURI(Uri.parse(store.api.address("sources/"+source)),mapOf("Authorization" to "Bearer "+store.token))
                    }
                },onRelease={it.stopPlayback()})
                OutlinedButton(onClick={store.perform {store.mark(player?.currentPosition ?: 0)}},enabled=!store.busy) {Text("Mark this moment")}
                for (note in notes) Text(note.getString("text")+" · "+(note.getLong("playbackUs")/1000000.0)+" s")
            }
            Row(verticalAlignment=Alignment.CenterVertically) {
                Checkbox(checked=consent,onCheckedChange={consent=it})
                Text("I have permission to store and review this footage privately.")
            }
            Button(onClick={picker.launch(arrayOf("video/mp4","video/webm"))},enabled=consent && !store.busy) {Text("Choose a video")}
        }
        if(store.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if(store.message.isNotEmpty()) Text(store.message)
    }
}
