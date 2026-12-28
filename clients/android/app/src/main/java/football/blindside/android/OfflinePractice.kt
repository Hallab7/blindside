package football.blindside.android

import android.content.Context
import android.os.SystemClock
import android.net.Uri
import android.util.AtomicFile
import android.util.Base64
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.io.File
import java.util.UUID

private fun persist(file:File,value:JSONObject) {
    val atomic=AtomicFile(file)
    val out=atomic.startWrite()
    try{out.write(value.toString().toByteArray());atomic.finishWrite(out)}catch(e:Exception){atomic.failWrite(out);throw e}
}
private fun folder(context:Context,owner:String)=File(context.filesDir,"rehearsals/"+owner).also{it.mkdirs()}

@Composable
fun OfflineShelf(store:Notebook,download:String?=null){
    val context=LocalContext.current
    val owner=store.activeOwner ?: return
    var version by remember{mutableIntStateOf(0)}
    var shelf by remember(owner){mutableStateOf(listOf<JSONObject>())}
    var item by rememberSaveable(owner){mutableStateOf("")}
    var reveal by rememberSaveable(owner){mutableStateOf(false)}
    var edit by rememberSaveable(owner,item){mutableStateOf("")}
    var refreshAt by remember{mutableLongStateOf(0L)}
    LaunchedEffect(owner,version){
        shelf=folder(context,owner).listFiles().orEmpty().filter{it.extension=="json"}.mapNotNull{file->
            val pack=runCatching{JSONObject(file.readText())}.getOrNull()
            if(pack!=null && pack.optString("owner")==owner && pack.optLong("expires")>System.currentTimeMillis())pack
            else{file.delete();null}
        }
        refreshAt=shelf.minOfOrNull{it.getLong("expires")}?:0L
    }
    LaunchedEffect(refreshAt){if(refreshAt>0){delay((refreshAt-System.currentTimeMillis()).coerceAtLeast(1));version++}}
    Text("Offline rehearsals",style=MaterialTheme.typography.headlineSmall)
    if(download!=null)Button(enabled=!store.busy,onClick={store.perform{
        val pack=JSONObject(store.api.request("lessons/"+download+"/pack",token=store.token))
        check(pack.getString("owner")==owner && pack.getString("id")==download)
        val file=File(folder(context,owner),download+".json")
        check(!file.exists() || !JSONObject(file.readText()).has("pending"))
        persist(file,pack);version++;store.message="Rehearsal downloaded."
    }}){Text("Download personal rehearsal")}
    if(shelf.isEmpty())Text("No downloaded lessons on this device.")
    for(pack in shelf)key(pack.getString("id")){
        val id=pack.getString("id")
        val file=File(folder(context,owner),id+".json")
        Text(pack.getString("question"),style=MaterialTheme.typography.titleMedium)
        TextButton(onClick={item=id;reveal=false;edit=pack.optJSONObject("pending")?.optString("edited")?:pack.optString("reflection")}){Text("Rehearse this decision")}
        if(item==id && pack.getLong("expires")>System.currentTimeMillis()){
            key(reveal){
                val movie=remember(pack,reveal){File.createTempFile("rehearsal-",".mp4",context.cacheDir).apply{
                    writeBytes(Base64.decode(pack.getString(if(reveal)"reveal" else "approach"),Base64.DEFAULT))
                }}
                DisposableEffect(movie){onDispose{movie.delete()}}
                AndroidView(modifier=Modifier.fillMaxWidth().aspectRatio(16f/9f),factory={ctx->VideoView(ctx).also{view->
                    view.setMediaController(MediaController(ctx).apply{setAnchorView(view)});view.setVideoURI(Uri.fromFile(movie))
                }},onRelease={it.stopPlayback()})
            }
            if(reveal)Text(pack.getString("outcome"))else OutlinedButton(onClick={reveal=true}){Text("Review outcome")}
            OutlinedTextField(edit,{edit=it},label={Text("Rehearsal reflection")})
            Button(enabled=edit.isNotBlank() && edit.length<=2400,onClick={
                try{pack.put("pending",JSONObject().put("operationId",UUID.randomUUID().toString()).put("original",pack.getString("reflection")).put("edited",edit));persist(file,pack);version++;store.message="Saved on device."}
                catch(e:Exception){store.message="Insufficient local storage."}
            }){Text("Keep on device")}
        }
        val pending=pack.optJSONObject("pending")
        if(pending!=null)Button(enabled=!store.busy,onClick={store.perform{
            try{
                store.write("lessons/"+id+"/sync-reflection",pending);pack.put("reflection",pending.getString("edited"));pack.remove("pending");store.message="Reflection synced."
            }catch(e:SessionFailure){
                if(e.status!=409)throw e
                val current=JSONObject(store.api.request("lessons/"+id,token=store.token)).getString("reflection")
                pack.put("reflection",current);store.message="Another device saved: "+current+". Edit your local draft and save again to merge."
            }
            persist(file,pack);version++
        }}){Text("Sync pending reflection")}
        else TextButton(onClick={if(item==id)item="";file.delete();version++}){Text("Remove downloaded copy")}
    }
}
