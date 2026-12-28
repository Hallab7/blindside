package football.blindside.android

import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

private fun command(vararg entries:Pair<String,Any>):JSONObject =
    JSONObject().apply { entries.forEach { (name,value) -> put(name,value) } }

suspend fun Notebook.write(path:String,input:JSONObject):JSONObject =
    JSONObject(api.request(path,"POST",token,jsonBody(input.toString())))

@Composable
fun NativeTraining(store:Notebook,back:()->Unit) {
    var rows by remember { mutableStateOf(listOf<JSONObject>()) }
    var cues by remember { mutableStateOf(listOf<JSONObject>()) }
    var selected by rememberSaveable { mutableStateOf("") }
    var detail by remember { mutableStateOf<JSONObject?>(null) }
    var version by remember { mutableIntStateOf(0) }
    BackToLibrary(selected.isNotEmpty()) { selected="";detail=null }
    LaunchedEffect(selected,version) {
        try {
            if(selected.isEmpty()){
                rows=JSONArray(store.api.request("lessons",token=store.token)).objects()
                cues=JSONObject(store.api.request("practice",token=store.token)).getJSONArray("cues").objects().filter { !it.getBoolean("retired") }
            }else detail=JSONObject(store.api.request("lessons/"+selected,token=store.token))
        }catch(e:Exception){store.message=e.message.orEmpty()}
    }
    TextButton(onClick={if(selected.isEmpty())back() else {selected="";detail=null}}){Text(if(selected.isEmpty())"Back to sessions" else "Back to training")}
    if(selected.isEmpty()){
        var panel by rememberSaveable {mutableStateOf("decisions")}
        for(mode in listOf("decisions","schedule","downloads"))FilterChip(selected=panel==mode,onClick={panel=mode},label={Text(mode)})
        if(panel=="schedule"){NativeSchedule(store);return}
        if(panel=="downloads"){OfflineShelf(store);return}
        Text("Decisions",style=MaterialTheme.typography.headlineMedium)
        if(rows.isEmpty())Text("Your published and assigned decisions appear here.")
        for(row in rows)OutlinedButton(onClick={selected=row.getString("id")}){Text(row.getString("question"))}
        Text("Field practice",style=MaterialTheme.typography.headlineSmall)
        var cue by rememberSaveable { mutableStateOf("") }
        OutlinedTextField(cue,{cue=it},label={Text("New practice cue")})
        Button(enabled=cue.isNotBlank() && !store.busy,onClick={store.perform {
            store.write("practice",command("id" to UUID.randomUUID().toString(),"action" to "cue","instruction" to cue,"situation" to "solo","minutes" to 5,"reps" to 5,"dueAt" to Instant.now().toString()))
            cue="";version++
        }}){Text("Save cue")}
        for(item in cues)key(item.getString("id")){
            Text(item.getString("instruction"),style=MaterialTheme.typography.titleMedium);Text(item.getString("exercise"))
            var note by rememberSaveable { mutableStateOf("") }
            OutlinedTextField(note,{note=it},label={Text("Practice note")})
            for(status in listOf("tried","no opportunity","unsure"))TextButton(enabled=!store.busy,onClick={store.perform {
                store.write("practice",command("action" to "log","id" to UUID.randomUUID().toString(),"cueId" to item.getString("id"),"status" to status,"note" to note))
                store.message="Field outcome saved.";note=""
            }}){Text("Log "+status)}
        }
    }else detail?.takeIf { it.getString("id")==selected }?.let { lesson ->
        val root="lessons/"+selected
        val response=lesson.optJSONObject("response")
        val revealed=!lesson.isNull("outcome")
        var opposite by rememberSaveable(selected) { mutableStateOf(false) }
        val phase=if(revealed){if(opposite)"opposite" else "reveal"}else "approach"
        Text(lesson.getString("question"),style=MaterialTheme.typography.headlineMedium)
        CoachDiscussion(store,lesson)
        if(response==null || revealed)key(selected,phase){
            var saved by remember { mutableStateOf<JSONObject?>(null) }
            var movie by remember { mutableStateOf<VideoView?>(null) }
            LaunchedEffect(root,phase) {
                try { saved=JSONObject(store.api.request(root+"/checkpoint",token=store.token)) }
                catch(e:Exception){ store.message=e.message.orEmpty() }
            }
            if(saved != null) {
            AndroidView(modifier=Modifier.fillMaxWidth().aspectRatio(16f/9f),factory={context->
                VideoView(context).also { view ->
                    movie = view
                    view.setOnPreparedListener { view.seekTo(saved?.optInt("positionMs") ?: 0) }
                    view.setMediaController(MediaController(context).apply {setAnchorView(view)})
                    view.setVideoURI(Uri.parse(store.api.address(root+"/"+phase)),mapOf("Authorization" to "Bearer "+store.token))
                }
            },onRelease={it.stopPlayback()})
            TextButton(enabled=!store.busy && movie != null,onClick={store.perform {
                val checkpoint=checkNotNull(saved)
                saved=store.write(root+"/checkpoint",command("operationId" to UUID.randomUUID().toString(),
                    "revision" to checkpoint.getInt("revision"),"phase" to checkpoint.getString("phase"),
                    "positionMs" to (movie?.currentPosition ?: 0).coerceIn(0,90000)))
                store.message="Position saved."
            }}){ Text("Save position for another device") }
            }
        }
        if(response==null){
            val choices=lesson.getJSONArray("options")
            val options=List(choices.length()){choices.getString(it)}+listOf("Unsure","Skip")
            var choice by rememberSaveable(selected) {mutableStateOf(options.first())}
            var reason by rememberSaveable(selected) {mutableStateOf("")}
            var confidence by rememberSaveable(selected) {mutableIntStateOf(3)}
            val op=rememberSaveable(selected){UUID.randomUUID().toString()}
            options.forEach { label-> FilterChip(selected=choice==label,onClick={choice=label},label={Text(label)}) }
            Text("Confidence "+confidence+" of 5")
            Slider(value=confidence.toFloat(),onValueChange={confidence=it.toInt()},valueRange=0f..5f,steps=4)
            OutlinedTextField(reason,{reason=it},label={Text("What did you see?")})
            Button(enabled=!store.busy,onClick={store.perform {
                store.write(root+"/answer",command("id" to op,"choice" to choice,"reason" to reason,"confidence" to confidence));version++
            }}){Text("Commit first response")}
        }else{
            Text("First response: "+response.getString("choice"));Text(response.getString("reason"))
            if(revealed){
                Text(lesson.getString("outcome"))
                if(lesson.optBoolean("author"))OfflineShelf(store,selected)
                if(lesson.optBoolean("paired"))TextButton(onClick={opposite=!opposite}){Text("Switch angle")}
                var reflection by rememberSaveable(selected) {mutableStateOf(lesson.optString("reflection"))}
                OutlinedTextField(reflection,{reflection=it},label={Text("Private reflection")})
                Button(enabled=!store.busy && reflection.isNotBlank(),onClick={store.perform{
                    store.write(root+"/reflection",command("text" to reflection));store.message="Reflection saved."
                }}){Text("Save reflection")}
            }else Button(enabled=!store.busy,onClick={store.perform {store.write(root+"/pass",JSONObject());version++}}){Text("Show me anyway · rehearsal")}
        }
    }
}

@Composable
private fun BackToLibrary(enabled:Boolean,action:()->Unit){androidx.activity.compose.BackHandler(enabled=enabled,onBack=action)}

@Composable
fun PublishDecision(store:Notebook,source:String) {
    var expanded by rememberSaveable(source){mutableStateOf(false)}
    OutlinedButton(onClick={expanded=!expanded}){Text("Author a decision")}
    if(!expanded)return
    var question by rememberSaveable(source){mutableStateOf("")};var choices by rememberSaveable(source){mutableStateOf("")}
    var result by rememberSaveable(source){mutableStateOf("")};var cut by rememberSaveable(source){mutableStateOf("2")}
    var start by rememberSaveable(source){mutableStateOf("0")};var end by rememberSaveable(source){mutableStateOf("4")}
    var neutral by rememberSaveable(source){mutableStateOf(false)}
    var op by rememberSaveable(source){mutableStateOf(UUID.randomUUID().toString())}
    OutlinedTextField(question,{question=it},label={Text("Decision question")});OutlinedTextField(choices,{choices=it},label={Text("Choices, one per line")})
    OutlinedTextField(result,{result=it},label={Text("What happened next?")})
    OutlinedTextField(start,{start=it},label={Text("Approach start, seconds")});OutlinedTextField(cut,{cut=it},label={Text("Freeze, seconds")});OutlinedTextField(end,{end=it},label={Text("End, seconds")})
    FilterChip(selected=neutral,onClick={neutral=!neutral},label={Text("I checked the approach for clues")})
    Button(enabled=neutral && !store.busy,onClick={store.perform {
        fun ms(s:String)=(s.toDouble()*1000).toLong()
        store.write("lessons",command("id" to op,"sourceId" to source,"question" to question,"options" to JSONArray(choices.lines().filter{it.isNotBlank()}),
            "outcome" to result,"startMs" to ms(start),"cutMs" to ms(cut),"endMs" to ms(end),"reviewedPrompt" to true))
        op=UUID.randomUUID().toString();expanded=false;store.message="Decision published."
    }}){Text("Publish decision")}
}
