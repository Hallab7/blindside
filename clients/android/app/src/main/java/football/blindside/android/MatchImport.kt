package football.blindside.android

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.security.MessageDigest

suspend fun importParts(context:Context,api:SessionService,token:String,uri:Uri,session:String,operation:String,size:Long)=withContext(Dispatchers.IO){
    val command=JSONObject().put("operationId",operation).put("sessionId",session).put("bytes",size).put("name","Training recording").put("privateReview",true)
    val transfer=JSONObject(api.request("uploads","POST",token,jsonBody(command.toString())))
    val root="uploads/"+transfer.getString("id")
    val received=JSONObject(api.request(root,token=token)).getJSONArray("parts").objects().associate { it.getInt("ordinal") to it.getString("digest") }
    val buffer=ByteArray(transfer.getInt("partSize"))
    checkNotNull(context.contentResolver.openInputStream(uri)).use { stream ->
        var offset=0L
        var part=0
        while(offset<size){
            val required=minOf(buffer.size.toLong(),size-offset).toInt()
            var available=0
            while(available<required){
                val count=stream.read(buffer,available,required-available)
                check(count>0){"Recording changed during import."};available+=count
            }
            val digest=MessageDigest.getInstance("SHA-256").apply{update(buffer,0,required)}.digest().joinToString(""){"%02x".format(it)}
            val previous=received[part]
            if(previous==null)api.request(root+"/parts/"+part,"PUT",token,buffer.toRequestBody("application/octet-stream".toMediaType(),0,required),mapOf("X-Part-Sha256" to digest))
            else check(previous==digest){"Choose the original recording."}
            part++;offset+=required
        }
        check(stream.read()==-1)
    }
    api.request(root+"/complete","POST",token,jsonBody("{}"))
}
