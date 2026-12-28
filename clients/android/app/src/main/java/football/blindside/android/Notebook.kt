package football.blindside.android

import android.app.Application
import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import football.blindside.contracts.CreateSession
import football.blindside.contracts.SessionDraft
import football.blindside.contracts.VenueSchedule
import java.io.File
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.asRequestBody
import org.json.JSONArray
import org.json.JSONObject

fun JSONArray.objects(): List<JSONObject> = List(length()) { getJSONObject(it) }
private fun newId() = UUID.randomUUID().toString()

class Notebook(private val app: Application) : AndroidViewModel(app) {
    val api = SessionService()
    private val vault = DeviceVault(app)
    private var grant by mutableStateOf(vault.load())
    val token get() = grant?.getString("token")
    val activeOwner get() = grant?.optString("accountId")
    val activeDevice get() = grant?.optString("deviceId")
    private val owner get() = checkNotNull(grant).getString("accountId")
    private fun journal() = app.getSharedPreferences("notebook-" + owner,Context.MODE_PRIVATE)
    var challenge by mutableStateOf("")
    var email by mutableStateOf("")
    var title by mutableStateOf("")
        private set
    var sessions by mutableStateOf(listOf<JSONObject>())
    var spaces by mutableStateOf(listOf<JSONObject>())
    var space by mutableStateOf<JSONObject?>(null)
        private set
    var selected by mutableStateOf<JSONObject?>(null)
    var source by mutableStateOf<String?>(null)
    var message by mutableStateOf("")
    var busy by mutableStateOf(false)

    init { if (token != null) perform { refresh() } }
    fun perform(action: suspend () -> Unit) {
        if (busy) return
        busy = true; message = ""
        viewModelScope.launch {
            try { action() }
            catch (e: SessionFailure) { if (e.status == 401 && token != null) reset(); message=e.message.orEmpty() }
            catch (e: Exception) { message = "Could not finish. Check the connection or choose the file again." }
            finally { busy=false }
        }
    }
    fun setDraft(value: String) {
        title = value
        journal().edit().putString("title",value).remove("create").apply()
    }
    suspend fun begin(address: String) {
        val data = api.request("auth/challenges","POST",body=jsonBody(JSONObject().put("email",address).toString()))
        challenge = JSONObject(data).getString("challengeId")
    }
    suspend fun confirm(code: String) {
        val body = JSONObject().put("challengeId",challenge).put("code",code).put("client","native").put("deviceLabel","Android")
        val device = JSONObject(api.request("auth/confirm","POST",body=jsonBody(body.toString())))
        vault.save(device);grant=device;challenge="";refresh()
    }
    suspend fun refresh() {
        email = JSONObject(api.request("me",token=token)).getString("email")
        sessions = JSONArray(api.request("sessions",token=token)).objects()
        spaces = JSONArray(api.request("workspaces",token=token)).objects()
        space = spaces.firstOrNull { it.getString("id") == journal().getString("workspace",owner) } ?: spaces.first()
        title = journal().getString("title","").orEmpty()
    }
    fun switchSpace(value: JSONObject) {
        selected=null;source=null;space=value
        journal().edit().putString("workspace",value.getString("id")).apply()
    }
    suspend fun createTeam(name: String) {
        val prefs = journal()
        val stored = prefs.getString("team-command",null)?.let {JSONObject(it)}
        val command = if (stored?.getString("name") == name) stored else JSONObject().put("name",name).put("operationId",newId())
        check(prefs.edit().putString("team-command",command.toString()).commit())
        val team = JSONObject(api.request("workspaces","POST",token,jsonBody(command.toString())))
        prefs.edit().remove("team-command").apply()
        refresh();switchSpace(team)
    }
    suspend fun create() {
        val prefs = journal()
        val command = prefs.getString("create",null) ?: run {
            val schedule = VenueSchedule(LocalDate.now().toString(),LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss")),ZoneId.systemDefault().id)
            Json.encodeToString(CreateSession(1,newId(),0,SessionDraft(title.trim(),schedule,emptyList()))).also {
                check(prefs.edit().putString("create",it).commit())
            }
        }
        val result = JSONObject(api.request("sessions","POST",token,jsonBody(command)))
        check(prefs.edit().remove("create").remove("title").commit())
        refresh();open(result.getString("sessionId"))
    }
    suspend fun open(id: String) {
        val record = JSONObject(api.request("sessions/" + id,token=token))
        selected=record;source=record.getJSONArray("sources").optJSONObject(0)?.getString("id")
    }
    private fun captureFile(id:String):File {
        val dir=File(app.filesDir,"capture/"+owner).also {it.mkdirs()};return File(dir,id+".mp4")
    }
    fun captureUri(id:String):Uri {
        val file=captureFile(id);check(file.length()==0L){"Upload the saved capture first."}
        return androidx.core.content.FileProvider.getUriForFile(app,app.packageName+".capture",file)
    }
    suspend fun finishCapture(id:String){
        val file=captureFile(id);check(file.length()>0){"No saved camera footage."}
        upload(androidx.core.content.FileProvider.getUriForFile(app,app.packageName+".capture",file));file.delete()
    }
    suspend fun upload(uri: Uri) {
        val id = checkNotNull(selected).getString("id")
        val prefs = journal()
        val key = "upload-" + id
        val saved = prefs.getString(key,null)?.let { JSONObject(it) }
        val operation = if (saved?.optString("uri") == uri.toString()) saved.getString("id") else newId()
        check(prefs.edit().putString(key,JSONObject().put("uri",uri.toString()).put("id",operation).toString()).commit())
        val size=app.contentResolver.openAssetFileDescriptor(uri,"r")?.use { it.length } ?: -1L
        if(size>32*1024*1024){
            importParts(app,api,checkNotNull(token),uri,id,operation,size)
            prefs.edit().remove(key).apply();open(id);return
        }
        val file = File.createTempFile("clip-", ".part",app.cacheDir)
        try {
            withContext(Dispatchers.IO) {
                checkNotNull(app.contentResolver.openInputStream(uri)).use { input ->
                    file.outputStream().use { out ->
                        val buffer = ByteArray(65536)
                        var total = 0
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            total += read
                            if (total > 32*1024*1024) throw SessionFailure(413)
                            out.write(buffer,0,read)
                        }
                    }
                }
            }
            val type = app.contentResolver.getType(uri) ?: "video/mp4"
            api.request("sessions/" + id + "/sources","POST",token,file.asRequestBody(type.toMediaType()),
                mapOf("Idempotency-Key" to operation,"X-Footage-Grant" to "private-owner"))
            prefs.edit().remove(key).apply()
            open(id)
        } finally { file.delete() }
    }
    suspend fun mark(milliseconds: Int) {
        val record = checkNotNull(selected)
        val id = record.getString("id")
        val draft = JSONObject(record.getJSONObject("draft").toString())
        val notes = draft.optJSONArray("playbackNotes") ?: JSONArray()
        notes.put(JSONObject().put("id",newId()).put("sourceId",checkNotNull(source)).put("playbackUs",milliseconds.coerceAtLeast(0)*1000L).put("text","Review this moment"))
        draft.put("playbackNotes",notes)
        val body = JSONObject().put("schemaVersion",1).put("operationId",newId()).put("baseRevision",record.getInt("revision")).put("draft",draft)
        api.request("sessions/" + id,"PATCH",token,jsonBody(body.toString()))
        open(id)
    }
    private fun reset() {
        vault.clear();grant=null;source=null;selected=null;sessions=emptyList();spaces=emptyList();space=null;title="";email="";challenge=""
    }
    suspend fun signOut() { api.request("auth/signout","POST",token,jsonBody("{}"));reset() }
}
